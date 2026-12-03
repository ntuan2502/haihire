import { PASSWORD_MIN_LENGTH } from "@haihire/shared";
import { IsNotEmpty, IsString, MinLength } from "class-validator";

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: "Current password is required" })
  currentPassword!: string;

  @IsString()
  @IsNotEmpty({ message: "New password is required" })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `New password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  newPassword!: string;
}
