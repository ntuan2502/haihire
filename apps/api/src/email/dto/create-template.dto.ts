import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { EmailTemplateType } from "@prisma/client";
import {
  EMAIL_BODY_MAX_LENGTH,
  EMAIL_SUBJECT_MAX_LENGTH,
  EMAIL_TEMPLATE_NAME_MAX_LENGTH,
} from "@haihire/shared";

export class CreateEmailTemplateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_TEMPLATE_NAME_MAX_LENGTH)
  name: string;

  @IsEnum(EmailTemplateType)
  @IsOptional()
  type?: EmailTemplateType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_SUBJECT_MAX_LENGTH)
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_BODY_MAX_LENGTH)
  body: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;
}
