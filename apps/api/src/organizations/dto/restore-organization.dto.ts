import {
  ORG_SLUG_MAX_LENGTH,
  ORG_SLUG_MIN_LENGTH,
  ORG_SLUG_REGEX,
} from "@haihire/shared";
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

export class RestoreOrganizationDto {
  @IsOptional()
  @IsString()
  @MinLength(ORG_SLUG_MIN_LENGTH, {
    message: `Slug must be at least ${ORG_SLUG_MIN_LENGTH} characters`,
  })
  @MaxLength(ORG_SLUG_MAX_LENGTH, {
    message: `Slug must be at most ${ORG_SLUG_MAX_LENGTH} characters`,
  })
  @Matches(ORG_SLUG_REGEX, {
    message:
      "Slug must contain only lowercase letters, numbers, and single hyphens",
  })
  newSlug?: string;
}
