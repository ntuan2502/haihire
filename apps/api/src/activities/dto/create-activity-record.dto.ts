import { ACTIVITY_TYPES } from "@haihire/shared";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { type ActivityType } from "../activities.service";

export class CreateActivityRecordDto {
  @IsString()
  @IsNotEmpty({ message: "Candidate ID is required" })
  candidateId!: string;

  @IsOptional()
  @IsString()
  applicationId?: string | null;

  @IsIn(ACTIVITY_TYPES, { message: "Invalid activity type" })
  type!: ActivityType;

  @IsString()
  @IsNotEmpty({ message: "Title is required" })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: "Description is required" })
  description!: string;

  @IsOptional()
  metadata?: Record<string, unknown> | null;
}
