import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from "class-validator";
import { isValidCandidatePhone } from "@haihire/shared";

/**
 * Validates that a phone field contains only digits (7-15), an optional leading `+`,
 * and balanced visual separators (` `, `-`, `.`, `(`, `)`), rejecting letters and special symbols.
 */
export function IsCandidatePhone(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      name: "isCandidatePhone",
      target: object.constructor,
      propertyName,
      options: {
        message: "Invalid phone number format",
        ...validationOptions,
      },
      validator: {
        validate(value: unknown, _args: ValidationArguments): boolean {
          if (value === undefined || value === null) return true;
          if (typeof value !== "string") return false;
          return isValidCandidatePhone(value);
        },
      },
    });
  };
}
