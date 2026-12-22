import { Global, Module, forwardRef } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { AuthActionTokenService } from "./auth-action-token.service";
import { JwtStrategy } from "./jwt.strategy";

import { PermissionResolverService } from "./permission-resolver.service";
import { RolesGuard } from "./roles.guard";
import { UserSecurityService } from "./user-security.service";
import { MinioModule } from "../minio/minio.module";
import { CommonModule } from "../common/common.module";
import { EmailModule } from "../email/email.module";
import { env } from "../config/env";

@Global()
@Module({
  imports: [
    MinioModule,
    CommonModule,
    forwardRef(() => EmailModule),
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.register({
      global: true,
      secret: env.JWT_SECRET,
      signOptions: {
        expiresIn: "15m",
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthActionTokenService,
    JwtStrategy,
    PermissionResolverService,
    RolesGuard,
    UserSecurityService,
  ],
  exports: [
    AuthService,
    AuthActionTokenService,
    JwtModule,
    PassportModule,
    PermissionResolverService,
    RolesGuard,
    UserSecurityService,
  ],
})
export class AuthModule {}
