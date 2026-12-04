import {
  IsIn,
  IsOptional,
  IsString,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from "class-validator";
import {
  SUPPORTED_ORG_LANGUAGES,
  isValidIanaTimezone,
  type OrgLanguage,
} from "@haihire/shared";

@ValidatorConstraint({ name: "isIanaTimezone", async: false })
export class IsIanaTimezoneConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === "string" && isValidIanaTimezone(value);
  }

  defaultMessage(): string {
    return "Timezone must be a valid IANA timezone identifier (e.g. Asia/Ho_Chi_Minh)";
  }
}

export class UpdateUserPreferencesDto {
  @IsOptional()
  @IsIn(SUPPORTED_ORG_LANGUAGES, {
    message: "Preferred language must be one of: vi, en",
  })
  preferredLanguage?: OrgLanguage | null;

  @IsOptional()
  @IsString()
  @Validate(IsIanaTimezoneConstraint)
  preferredTimezone?: string | null;
}
