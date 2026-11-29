import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

const EMAIL_SETTING_PROVIDERS = [
  "SIMULATED",
  "SMTP",
  "RESEND",
  "SENDGRID",
] as const;

export class UpdateEmailSettingDto {
  @IsIn(EMAIL_SETTING_PROVIDERS)
  @IsOptional()
  provider?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  fromName?: string;

  @IsString()
  @MaxLength(254)
  @ValidateIf((_, val) => typeof val === "string" && val.trim().length > 0)
  @IsEmail()
  @IsOptional()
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
