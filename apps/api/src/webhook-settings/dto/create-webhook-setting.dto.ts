import {
  IsIn,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
} from "class-validator";
import {
  type WebhookEventType,
  type WebhookProviderType,
  WEBHOOK_CHAT_ID_MAX_LENGTH,
  WEBHOOK_EVENT_TYPES,
  WEBHOOK_PROVIDER_TYPES,
  WEBHOOK_SECRET_MAX_LENGTH,
  WEBHOOK_URL_MAX_LENGTH,
} from "@haihire/shared";
import { IsProviderConfigValidConstraint } from "../webhook-settings.validator";

export class CreateWebhookSettingDto {
  @IsIn(WEBHOOK_EVENT_TYPES)
  @IsNotEmpty()
  eventType: WebhookEventType;

  @IsIn(WEBHOOK_PROVIDER_TYPES)
  @IsNotEmpty()
  provider: WebhookProviderType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(WEBHOOK_URL_MAX_LENGTH)
  @Validate(IsProviderConfigValidConstraint)
  webhookUrl: string;

  @IsString()
  @MaxLength(WEBHOOK_SECRET_MAX_LENGTH)
  @IsOptional()
  secretToken?: string;

  @IsString()
  @MaxLength(WEBHOOK_CHAT_ID_MAX_LENGTH)
  @IsOptional()
  chatId?: string;

  @IsBoolean()
  @IsOptional()
  isEnabled?: boolean;
}
