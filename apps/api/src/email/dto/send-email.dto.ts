import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import {
  EMAIL_BODY_MAX_LENGTH,
  EMAIL_FROM_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  EMAIL_SUBJECT_MAX_LENGTH,
} from "@haihire/shared";

export class SendEmailDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(EMAIL_MAX_LENGTH)
  to: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_FROM_NAME_MAX_LENGTH)
  recipientName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_SUBJECT_MAX_LENGTH)
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_BODY_MAX_LENGTH)
  body: string;

  @IsString()
  @IsOptional()
  templateType?: string;

  @IsString()
  @IsOptional()
  templateId?: string;

  @IsString()
  @IsOptional()
  templateName?: string;

  @IsString()
  @IsOptional()
  candidateId?: string;

  @IsString()
  @IsOptional()
  applicationId?: string;

  @IsOptional()
  variables?: Record<string, string>;

  @IsBoolean()
  @IsOptional()
  isAutomated?: boolean;

  @IsBoolean()
  @IsOptional()
  bypassDedup?: boolean;
}

export class SendTestEmailDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(EMAIL_MAX_LENGTH)
  to: string;
}
