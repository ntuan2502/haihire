import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
  isEmail,
} from "class-validator";

const EMAIL_SETTING_PROVIDERS = [
  "SIMULATED",
  "SMTP",
  "RESEND",
  "SENDGRID",
] as const;

@ValidatorConstraint({ name: "isOptionalNonBlankEmail", async: false })
class OptionalNonBlankEmailConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== "string") return false;
    if (value.trim().length === 0) return true;
    return isEmail(value);
  }

  defaultMessage(): string {
    return "fromEmail must be an email";
  }
}

export class UpdateEmailSettingDto {
  @IsIn(EMAIL_SETTING_PROVIDERS)
  @IsOptional()
  provider?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  fromName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  @Validate(OptionalNonBlankEmailConstraint)
  fromEmail?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  smtpHost?: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  smtpPort?: number;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  smtpUser?: string;

  @IsString()
  @MaxLength(1024)
  @IsOptional()
  smtpPass?: string;

  @IsString()
  @MaxLength(1024)
  @IsOptional()
  resendApiKey?: string;

  @IsString()
  @MaxLength(1024)
  @IsOptional()
  sendgridApiKey?: string;
}
