import { Transform } from "class-transformer";
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class GetInviteLinksQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === "true" || value === true)
  @IsBoolean()
  includeRevoked?: boolean;
}

export class SwitchOrgDto {
  @IsString()
  @IsNotEmpty({ message: "Organization ID is required" })
  organizationId!: string;
}
