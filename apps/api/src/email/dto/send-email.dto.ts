import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
} from "class-validator";

export class SendEmailDto {
  @IsEmail()
  @IsNotEmpty()
  to: string;

  @IsString()
  @IsNotEmpty()
  recipientName: string;

  @IsString()
  @IsNotEmpty()
  subject: string;

  @IsString()
  @IsNotEmpty()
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
  to: string;
}
