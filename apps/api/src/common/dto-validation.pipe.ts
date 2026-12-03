import {
  BadRequestException,
  ValidationPipe,
  type ArgumentMetadata,
  type PipeTransform,
  type Type,
  type ValidationError,
} from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import type { ZodType } from "zod";

function createValidationBadRequest(
  messages: string[],
  fieldErrors?: Record<string, string>,
): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    error: "Bad Request",
    code: APP_ERROR_CODES.VALIDATION_ERROR,
    message: messages,
    ...(fieldErrors && Object.keys(fieldErrors).length > 0
      ? { fieldErrors }
      : {}),
  });
}

function extractValidationMessages(errors: ValidationError[]): string[] {
  const messages: string[] = [];
  for (const err of errors) {
    if (err.constraints) {
      messages.push(...Object.values(err.constraints));
    }
    if (err.children && err.children.length > 0) {
      messages.push(...extractValidationMessages(err.children));
    }
  }
  return messages;
}

function collectValidationFieldErrors(
  errors: ValidationError[],
  parentPath = "",
  out: Record<string, string> = {},
): Record<string, string> {
  for (const err of errors) {
    const path = parentPath ? `${parentPath}.${err.property}` : err.property;
    if (err.constraints && path && !(path in out)) {
      const firstConstraint = Object.values(err.constraints)[0];
      if (firstConstraint) {
        out[path] = firstConstraint;
      }
    }
    if (err.children && err.children.length > 0) {
      collectValidationFieldErrors(err.children, path, out);
    }
  }
  return out;
}

/**
 * Formats class-validator errors into a machine-readable VALIDATION_ERROR response.
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): BadRequestException {
  return createValidationBadRequest(
    extractValidationMessages(errors),
    collectValidationFieldErrors(errors),
  );
}

export class ZodValidationPipe<T = unknown> implements PipeTransform {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown, _metadata?: ArgumentMetadata): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issues =
        result.error.issues ||
        (
          result.error as {
            errors?: Array<{ path: (string | number)[]; message: string }>;
          }
        ).errors ||
        [];
      const fieldErrors: Record<string, string> = {};
      const messages = issues.map((err) => {
        const path = err.path.join(".");
        if (path && !(path in fieldErrors)) {
          fieldErrors[path] = err.message;
        }
        return path ? `${path}: ${err.message}` : err.message;
      });
      throw createValidationBadRequest(messages, fieldErrors);
    }
    return result.data;
  }
}

function isZodSchema(target: unknown): target is ZodType<unknown> {
  return (
    target !== null &&
    typeof target === "object" &&
    typeof (target as { safeParse?: unknown }).safeParse === "function"
  );
}

/**
 * Creates a validation pipe that explicitly preserves and enforces either:
 * 1. DTO metatype with class-validator (immune to bundler decorator metadata stripping), or
 * 2. Centralized Zod schema from @haihire/shared (zero reflection/metadata dependency).
 */
export function DtoPipe<T>(
  expectedTypeOrSchema: Type<T> | ZodType<T>,
): PipeTransform {
  if (isZodSchema(expectedTypeOrSchema)) {
    return new ZodValidationPipe(expectedTypeOrSchema);
  }
  return new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    expectedType: expectedTypeOrSchema,
    exceptionFactory: validationExceptionFactory,
  });
}
