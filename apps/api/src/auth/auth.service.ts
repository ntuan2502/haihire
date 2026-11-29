import { Injectable, Inject, Logger, Optional } from "@nestjs/common";
import type Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";
import { PermissionResolverService } from "./permission-resolver.service";
import { JwtService } from "@nestjs/jwt";
import { EventsService } from "../events/events.service";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { PrismaService, runInTransaction } from "../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { UpdateUserPreferencesDto } from "./dto/update-user-preferences.dto";
import {
  AppUnauthorizedException,
  AppConflictException,
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
  AppServiceUnavailableException,
} from "../common/app-exception";
import {
  APP_ERROR_CODES,
  USER_SECURITY_ACTIONS,
  canonicalizeTimezone,
  formatUserDisplayName,
  normalizeNameInput,
  Role,
  type NameDisplayOrder,
  type Permission,
  type RegisterSchema,
  type UpdateUserProfileSchema,
  PERMISSIONS,
  hasPermission,
} from "@haihire/shared";
import { BCRYPT_SALT_ROUNDS, DEMO_ACCOUNTS, DEMO_PASSWORD } from "./constants";
import { ensureDefaultDemoAccounts } from "../prisma/demo-seed.util";
import { env } from "../config/env";
import { toInstant } from "../common/date.util";
import { MinioService, type UploadResult } from "../minio/minio.service";
import {
  ALLOWED_LOGO_EXTENSIONS,
  resolveImageMimeType,
  validateUploadedAvatarFile,
} from "../common/upload-utils";
import {
  buildGravatarUrl,
  buildUploadedUserAvatarUrl,
} from "./user-avatar.util";
import {
  ORG_SUMMARY_SELECT,
  getPreferredMembershipOrderBy,
  getPreferredOwnedOrgOrderBy,
  serializeOrganizationSummary,
} from "../organizations/organization-logo.util";
import { UserSecurityService } from "./user-security.service";

const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const USER_PROFILE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  avatarSource: true,
  preferredLanguage: true,
  preferredTimezone: true,
  createdAt: true,
} as const;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(JwtService)
    private readonly jwtService: JwtService,
    @Optional()
    @Inject(REDIS_CLIENT)
    private readonly redis?: Redis,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(EventsService)
    private readonly events?: EventsService,
    @Optional()
    @Inject(MinioService)
    private readonly minioService?: MinioService,
    @Optional()
    @Inject(UserSecurityService)
    private readonly userSecurity?: UserSecurityService,
  ) {}

  async validateRecruiter(dto: LoginDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();

    let user = await this.prisma.user.findFirst({
      where: { email: normalizedEmail },
      select: {
        ...USER_PROFILE_SELECT,
        password: true,
        tokenVersion: true,
      },
    });

    // Auto-provision demo accounts in non-production environments if SEED_DEMO_ON_BOOT is enabled
    const isDevOrDemoEnabled =
      env.NODE_ENV !== "production" && env.SEED_DEMO_ON_BOOT;

    if (!user && isDevOrDemoEnabled) {
      const demoAccountList = [DEMO_ACCOUNTS.ADMIN];
      const matchedDemo = demoAccountList.find(
        (a) => a.email.toLowerCase() === normalizedEmail,
      );

      if (matchedDemo && DEMO_PASSWORD && dto.password === DEMO_PASSWORD) {
        await ensureDefaultDemoAccounts(this.prisma);
        user = await this.prisma.user.findFirst({
          where: { email: normalizedEmail },
          select: {
            ...USER_PROFILE_SELECT,
            password: true,
            tokenVersion: true,
          },
        });
      }
    }

    if (!user || !user.password) {
      await bcrypt.compare(dto.password, DUMMY_BCRYPT_HASH);
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.INVALID_CREDENTIALS,
        "Invalid email or password",
      );
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      await this.userSecurity?.logEvent(
        user.id,
        USER_SECURITY_ACTIONS.AUTH_LOGIN_FAILED,
        "WARNING",
        { reason: "invalid_password" },
      );
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.INVALID_CREDENTIALS,
        "Invalid email or password",
      );
    }

    const { password: _, ...sanitizedUser } = user;

    const legacyOrgId = (
      sanitizedUser as unknown as { organizationId?: string | null }
    )?.organizationId;
    const legacyRole = (sanitizedUser as unknown as { role?: string })?.role;

    let activeOrgId: string | null = legacyOrgId ?? null;
    let activeRole: Role = ((legacyRole as Role) || "MEMBER") as Role;
    let organization = null;
    let isOwner = false;

    if (activeOrgId) {
      const candidateOrg = await this.prisma.organization.findUnique({
        where: { id: activeOrgId },
        select: { ...ORG_SUMMARY_SELECT, deletedAt: true },
      });
      if (candidateOrg && !candidateOrg.deletedAt) {
        const { deletedAt: _deletedAt, ...activeOrg } = candidateOrg;
        organization = activeOrg;
        isOwner = Boolean(organization.ownerId === sanitizedUser.id);
        if (this.prisma.organizationMember?.findFirst) {
          const member = await this.prisma.organizationMember.findFirst({
            where: {
              organizationId: organization.id,
              userId: sanitizedUser.id,
            },
            select: { role: true },
          });
          if (member) activeRole = member.role as Role;
        }
      } else {
        activeOrgId = null;
      }
    }
    if (!organization) {
      if (this.prisma.organizationMember?.findFirst) {
        const member = await this.prisma.organizationMember.findFirst({
          where: { userId: sanitizedUser.id },
          orderBy: getPreferredMembershipOrderBy(),
          select: { organizationId: true, role: true },
        });
        if (member) {
          const candidateOrg = await this.prisma.organization.findUnique({
            where: { id: member.organizationId },
            select: { ...ORG_SUMMARY_SELECT, deletedAt: true },
          });
          if (candidateOrg && !candidateOrg.deletedAt) {
            const { deletedAt: _deletedAt, ...activeOrg } = candidateOrg;
            activeOrgId = member.organizationId;
            activeRole = member.role as Role;
            organization = activeOrg;
            isOwner = Boolean(organization.ownerId === sanitizedUser.id);
          } else if (
            candidateOrg?.deletedAt &&
            typeof this.prisma.organizationMember?.findMany === "function" &&
            typeof this.prisma.organization?.findMany === "function"
          ) {
            const memberships = await this.prisma.organizationMember.findMany({
              where: { userId: sanitizedUser.id },
              orderBy: getPreferredMembershipOrderBy(),
              select: { organizationId: true, role: true },
            });
            const orgIds = memberships.map((m) => m.organizationId);
            if (orgIds.length > 0) {
              const activeOrgs = await this.prisma.organization.findMany({
                where: { id: { in: orgIds }, deletedAt: null },
                select: ORG_SUMMARY_SELECT,
              });
              const orgMap = new Map(activeOrgs.map((o) => [o.id, o]));
              for (const m of memberships) {
                const activeOrg = orgMap.get(m.organizationId);
                if (activeOrg) {
                  activeOrgId = m.organizationId;
                  activeRole = m.role as Role;
                  organization = activeOrg;
                  isOwner = Boolean(organization.ownerId === sanitizedUser.id);
                  break;
                }
              }
            }
          }
        }
      }
      if (!organization) {
        const owned = await this.prisma.organization.findFirst({
          where: { ownerId: sanitizedUser.id, deletedAt: null },
          orderBy: getPreferredOwnedOrgOrderBy(),
          select: ORG_SUMMARY_SELECT,
        });
        if (owned) {
          organization = owned;
          activeOrgId = owned.id;
          activeRole = Role.ADMIN;
          isOwner = true;
        }
      }
    }

    const orgOrder: NameDisplayOrder =
      organization?.nameDisplayOrder === "LAST_FIRST"
        ? "LAST_FIRST"
        : "FIRST_LAST";

    return {
      ...sanitizedUser,
      organizationId: activeOrgId,
      role: activeRole,
      name: formatUserDisplayName(sanitizedUser, orgOrder),
      isOwner,
      organization: organization
        ? serializeOrganizationSummary(organization)
        : null,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.validateRecruiter(dto);
    const sessionId = await this.userSecurity?.createSession(user.id);

    const tokenVersion = user.tokenVersion ?? 0;
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId ?? undefined,
      tokenVersion,
      ...(sessionId ? { sid: sessionId } : {}),
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: "refresh",
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        tokenVersion,
        ...(sessionId ? { sid: sessionId } : {}),
        jti: crypto.randomUUID(),
      },
      { expiresIn: "7d" },
    );

    await this.userSecurity?.logEvent(
      user.id,
      USER_SECURITY_ACTIONS.AUTH_LOGIN,
      "SUCCESS",
      {
        method: "password",
        ...(sessionId ? { sessionId } : {}),
      },
    );

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  private async resolveSessionOrgContext(
    userId: string,
    preferredOrgId?: string | null,
    legacyOrgId?: string | null,
    legacyRole?: string,
  ): Promise<{ activeOrgId: string | null; activeRole: Role }> {
    const requestedOrgId = preferredOrgId ?? legacyOrgId ?? null;
    let activeOrgId: string | null = null;
    let activeRole: Role = Role.MEMBER;

    if (requestedOrgId) {
      const org = await this.prisma.organization?.findUnique?.({
        where: { id: requestedOrgId },
        select: { id: true, ownerId: true, deletedAt: true },
      });
      if (org && !org.deletedAt) {
        const isOwner = Boolean(org.ownerId === userId);
        if (this.prisma.organizationMember?.findFirst) {
          const member = await this.prisma.organizationMember.findFirst({
            where: { organizationId: org.id, userId },
            select: { role: true },
          });
          if (member) {
            activeOrgId = org.id;
            activeRole = (isOwner ? Role.ADMIN : member.role) as Role;
          } else if (isOwner) {
            activeOrgId = org.id;
            activeRole = Role.ADMIN;
          }
        } else {
          activeOrgId = org.id;
          activeRole = isOwner
            ? Role.ADMIN
            : (((legacyRole as Role) || Role.MEMBER) as Role);
        }
      } else if (!this.prisma.organization?.findUnique && legacyOrgId) {
        activeOrgId = legacyOrgId;
        activeRole = ((legacyRole as Role) || Role.MEMBER) as Role;
      }
    }

    if (!activeOrgId && this.prisma.organizationMember?.findFirst) {
      const member = await this.prisma.organizationMember.findFirst({
        where: { userId },
        orderBy: getPreferredMembershipOrderBy(),
        select: { organizationId: true, role: true },
      });
      if (member) {
        const org = await this.prisma.organization?.findUnique?.({
          where: { id: member.organizationId },
          select: { id: true, ownerId: true, deletedAt: true },
        });
        if (org && !org.deletedAt) {
          activeOrgId = member.organizationId;
          const isOwner = Boolean(org.ownerId === userId);
          activeRole = (isOwner ? Role.ADMIN : member.role) as Role;
        } else if (!org && !this.prisma.organization?.findUnique) {
          activeOrgId = member.organizationId;
          activeRole = member.role as Role;
        } else if (
          org?.deletedAt &&
          typeof this.prisma.organizationMember?.findMany === "function" &&
          typeof this.prisma.organization?.findMany === "function"
        ) {
          const memberships = await this.prisma.organizationMember.findMany({
            where: { userId },
            orderBy: getPreferredMembershipOrderBy(),
            select: { organizationId: true, role: true },
          });
          const orgIds = memberships.map((m) => m.organizationId);
          if (orgIds.length > 0) {
            const activeOrgs = await this.prisma.organization.findMany({
              where: { id: { in: orgIds }, deletedAt: null },
              select: { id: true, ownerId: true },
            });
            const orgMap = new Map(activeOrgs.map((o) => [o.id, o]));
            for (const m of memberships) {
              const activeOrg = orgMap.get(m.organizationId);
              if (activeOrg) {
                activeOrgId = m.organizationId;
                const isOwner = Boolean(activeOrg.ownerId === userId);
                activeRole = (isOwner ? Role.ADMIN : m.role) as Role;
                break;
              }
            }
          }
        }
      }
    }

    if (!activeOrgId && this.prisma.organization?.findFirst) {
      const owned = await this.prisma.organization.findFirst({
        where: { ownerId: userId, deletedAt: null },
        orderBy: getPreferredOwnedOrgOrderBy(),
        select: { id: true },
      });
      if (owned) {
        activeOrgId = owned.id;
        activeRole = Role.ADMIN;
      }
    }

    return { activeOrgId, activeRole };
  }

  /**
   * Issues fresh access & refresh JWTs scoped to a specific organization after
   * org creation, join, switch, or deletion.
   */
  async issueOrgSessionTokens(
    userId: string,
    targetOrgId: string | null,
    sessionId?: string | null,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    hasOrg: boolean;
    role: Role;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "User session expired or not found",
      );
    }

    let activeOrgId: string | null = null;
    let activeRole: Role = Role.MEMBER;

    if (targetOrgId) {
      const org = await this.prisma.organization?.findUnique?.({
        where: { id: targetOrgId },
        select: { id: true, ownerId: true },
      });
      if (org) {
        const isOwner = Boolean(org.ownerId === user.id);
        const member = this.prisma.organizationMember?.findFirst
          ? await this.prisma.organizationMember.findFirst({
              where: { organizationId: org.id, userId: user.id },
              select: { role: true },
            })
          : null;
        if (isOwner || member) {
          activeOrgId = org.id;
          activeRole = isOwner
            ? Role.ADMIN
            : (member?.role as Role) || Role.MEMBER;
        }
      }
    }

    const tokenVersion = user.tokenVersion ?? 0;
    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: activeRole,
      organizationId: activeOrgId ?? undefined,
      tokenVersion,
      ...(sessionId ? { sid: sessionId } : {}),
    });
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: "refresh",
        ...(activeOrgId ? { organizationId: activeOrgId } : {}),
        tokenVersion,
        ...(sessionId ? { sid: sessionId } : {}),
        jti: crypto.randomUUID(),
      },
      { expiresIn: "7d" },
    );

    return {
      accessToken,
      refreshToken,
      hasOrg: Boolean(activeOrgId),
      role: activeRole,
    };
  }

  async register(dto: RegisterSchema) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const firstName = normalizeNameInput(dto.firstName);
    const lastName = normalizeNameInput(dto.lastName);

    if (!firstName || !lastName) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "First name and last name are required.",
      );
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new AppConflictException(
        APP_ERROR_CODES.USER_EMAIL_EXISTS,
        "An account with this email address already exists.",
      );
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const id = crypto.randomUUID();

    try {
      await this.prisma.user.create({
        data: {
          id,
          email: normalizedEmail,
          firstName,
          lastName,
          password: hashedPassword,
          tokenVersion: 0,
          updatedAt: toInstant(),
        },
      });
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === "P2002") {
        throw new AppConflictException(
          APP_ERROR_CODES.USER_EMAIL_EXISTS,
          "An account with this email address already exists.",
        );
      }
      throw err;
    }

    const displayName = formatUserDisplayName({ firstName, lastName });
    const user = {
      id,
      email: normalizedEmail,
      firstName,
      lastName,
      name: displayName,
      role: "MEMBER" as const,
      avatarUrl: null,
      avatarSource: "NONE" as const,
      preferredLanguage: null,
      preferredTimezone: null,
      organizationId: null,
      organization: null,
      isOwner: false,
      tokenVersion: 0,
      createdAt: new Date(),
    };

    const sessionId = await this.userSecurity?.createSession(user.id);
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenVersion: 0,
      ...(sessionId ? { sid: sessionId } : {}),
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: "refresh",
        tokenVersion: 0,
        ...(sessionId ? { sid: sessionId } : {}),
        jti: crypto.randomUUID(),
      },
      { expiresIn: "7d" },
    );

    await this.userSecurity?.logEvent(
      user.id,
      USER_SECURITY_ACTIONS.AUTH_LOGIN,
      "SUCCESS",
      {
        method: "register",
        ...(sessionId ? { sessionId } : {}),
      },
    );

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  async refreshToken(dto: RefreshTokenDto) {
    if (!dto.refreshToken) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "No refresh token provided",
      );
    }

    let decoded: {
      sub: string;
      type?: string;
      organizationId?: string | null;
      tokenVersion?: number;
      sid?: string;
      jti?: string;
    };
    try {
      decoded = this.jwtService.verify(dto.refreshToken);
    } catch {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "Invalid or expired refresh token",
      );
    }

    if (decoded.type !== "refresh" || !decoded.sub) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "Invalid refresh token payload",
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "User not found or account has been deactivated",
      );
    }

    const decodedTokenVersion = decoded.tokenVersion ?? 0;
    const userTokenVersion = user.tokenVersion ?? 0;
    if (decodedTokenVersion !== userTokenVersion) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "Token has been revoked",
      );
    }

    // Refresh Token Rotation (RTR): Detect reuse of previously exchanged refresh token
    if (this.redis && decoded.jti) {
      try {
        const rtKey = `revoked_rt:${decoded.jti}`;
        const setResult = await this.redis.set(
          rtKey,
          "1",
          "EX",
          7 * 24 * 3600,
          "NX",
        );
        if (setResult === null) {
          // Token reuse detected! Invalidate all sessions for this user.
          await this.prisma.user.update({
            where: { id: user.id },
            data: { tokenVersion: { increment: 1 } },
          });
          await this.userSecurity?.revokeAllSessions(user.id);
          throw new AppUnauthorizedException(
            APP_ERROR_CODES.USER_SESSION_EXPIRED,
            "Compromised refresh token reuse detected. All sessions revoked.",
          );
        }
      } catch (err) {
        if (err instanceof AppUnauthorizedException) throw err;
        this.logger.warn(
          `Redis RTR check failed for token '${decoded.jti}': ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (decoded.sid && this.userSecurity) {
      await this.userSecurity.refreshSession(decoded.sid, user.id);
    }

    const legacyOrgId = (user as unknown as { organizationId?: string | null })
      ?.organizationId;
    const legacyRole = (user as unknown as { role?: string })?.role;
    const { activeOrgId, activeRole } = await this.resolveSessionOrgContext(
      user.id,
      decoded.organizationId,
      legacyOrgId,
      legacyRole,
    );

    const payload = {
      sub: user.id,
      email: user.email,
      role: activeRole,
      organizationId: activeOrgId ?? undefined,
      tokenVersion: userTokenVersion,
      ...(decoded.sid ? { sid: decoded.sid } : {}),
    };

    const newAccessToken = this.jwtService.sign(payload);
    const newRefreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: "refresh",
        ...(activeOrgId ? { organizationId: activeOrgId } : {}),
        tokenVersion: userTokenVersion,
        ...(decoded.sid ? { sid: decoded.sid } : {}),
        jti: crypto.randomUUID(),
      },
      { expiresIn: "7d" },
    );

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      hasOrg: Boolean(activeOrgId),
    };
  }

  async logout(
    userId: string,
    activeOrgId?: string | null,
    sessionId?: string | null,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        tokenVersion: true,
      },
    });

    if (user) {
      const now = toInstant();
      const singleSessionRevoked =
        sessionId && this.userSecurity
          ? await this.userSecurity.revokeSessionQuietly(userId, sessionId)
          : false;

      if (!singleSessionRevoked) {
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            tokenVersion: { increment: 1 },
            updatedAt: now,
          },
        });
      }

      if (
        activeOrgId &&
        typeof this.prisma.organizationMember?.updateMany === "function"
      ) {
        await this.prisma.organizationMember.updateMany({
          where: { userId, organizationId: activeOrgId },
          data: { lastAccessedAt: now },
        });
      }

      await this.userSecurity?.logEvent(
        userId,
        USER_SECURITY_ACTIONS.AUTH_LOGOUT,
        "SUCCESS",
        sessionId ? { sessionId } : null,
      );
    }
  }

  async logoutWithRefreshToken(refreshToken: string): Promise<void> {
    if (!refreshToken) return;
    try {
      const decoded = this.jwtService.verify<{
        sub?: string;
        type?: string;
        organizationId?: string | null;
        sid?: string;
      }>(refreshToken);
      if (decoded?.sub && decoded.type === "refresh") {
        await this.logout(decoded.sub, decoded.organizationId, decoded.sid);
      }
    } catch {
      // Ignore expired or invalid refresh tokens during logout
    }
  }

  async changePassword(
    userId: string,
    currentPass: string,
    newPass: string,
    requestedOrgId?: string | null,
  ): Promise<{
    success: boolean;
    accessToken: string;
    refreshToken: string;
    user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      name: string;
      role: string;
      avatarUrl: string | null;
      avatarSource?: string;
      preferredLanguage: string | null;
      preferredTimezone: string | null;
      organizationId: string | null;
      createdAt: Date | string;
    };
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_PROFILE_SELECT,
        password: true,
        tokenVersion: true,
      },
    });

    if (!user || !user.password) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.UNAUTHORIZED,
        "User not found or password not configured",
      );
    }

    const isMatch = await bcrypt.compare(currentPass, user.password);
    if (!isMatch) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.INVALID_CURRENT_PASSWORD,
        "Current password does not match",
      );
    }

    const hashedPassword = await bcrypt.hash(newPass, BCRYPT_SALT_ROUNDS);
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
        updatedAt: toInstant(),
      },
      select: {
        ...USER_PROFILE_SELECT,
        tokenVersion: true,
      },
    });

    const legacyOrgId = (
      updatedUser as unknown as { organizationId?: string | null }
    )?.organizationId;
    const legacyRole = (updatedUser as unknown as { role?: string })?.role;
    const { activeOrgId, activeRole } = await this.resolveSessionOrgContext(
      updatedUser.id,
      requestedOrgId,
      legacyOrgId,
      legacyRole,
    );

    await this.userSecurity?.revokeAllSessions(userId);
    const nextSessionId = await this.userSecurity?.createSession(
      updatedUser.id,
    );

    const tokenVersion = updatedUser.tokenVersion ?? 0;
    const payload = {
      sub: updatedUser.id,
      email: updatedUser.email,
      role: activeRole,
      organizationId: activeOrgId ?? undefined,
      tokenVersion,
      ...(nextSessionId ? { sid: nextSessionId } : {}),
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(
      {
        sub: updatedUser.id,
        type: "refresh",
        ...(activeOrgId ? { organizationId: activeOrgId } : {}),
        tokenVersion,
        ...(nextSessionId ? { sid: nextSessionId } : {}),
        jti: crypto.randomUUID(),
      },
      { expiresIn: "7d" },
    );

    await this.userSecurity?.logEvent(
      updatedUser.id,
      USER_SECURITY_ACTIONS.AUTH_PASSWORD_CHANGED,
      "SUCCESS",
      {
        revokedPreviousSessions: true,
      },
    );

    const org = activeOrgId
      ? await this.prisma.organization.findUnique({
          where: { id: activeOrgId },
          select: { nameDisplayOrder: true, deletedAt: true },
        })
      : null;
    const orgOrder: NameDisplayOrder =
      org && !org.deletedAt && org.nameDisplayOrder === "LAST_FIRST"
        ? "LAST_FIRST"
        : "FIRST_LAST";

    return {
      success: true,
      accessToken,
      refreshToken,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        name: formatUserDisplayName(updatedUser, orgOrder),
        role: activeRole,
        avatarUrl: updatedUser.avatarUrl,
        avatarSource:
          (updatedUser as { avatarSource?: string }).avatarSource ?? "NONE",
        preferredLanguage: updatedUser.preferredLanguage,
        preferredTimezone: updatedUser.preferredTimezone,
        organizationId: activeOrgId,
        createdAt: updatedUser.createdAt,
      },
    };
  }

  async getProfile(userId: string, requestedOrgId?: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_PROFILE_SELECT,
    });

    if (!user) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "User session expired or not found",
      );
    }

    const legacyOrgId = (user as unknown as { organizationId?: string | null })
      ?.organizationId;
    const legacyRole = (user as unknown as { role?: string })?.role;

    let organization = null;
    let isOwner = false;
    let activeOrgId: string | null = null;
    let activeRole: Role = Role.MEMBER;
    const preferredOrgId = requestedOrgId ?? legacyOrgId ?? null;

    if (preferredOrgId) {
      const candidateOrg = await this.prisma.organization.findUnique({
        where: { id: preferredOrgId },
        select: { ...ORG_SUMMARY_SELECT, deletedAt: true },
      });
      if (candidateOrg && !candidateOrg.deletedAt) {
        const { deletedAt: _deletedAt, ...activeCandidateOrg } = candidateOrg;
        const ownerMatch = Boolean(activeCandidateOrg.ownerId === user.id);
        if (this.prisma.organizationMember?.findFirst) {
          const member = await this.prisma.organizationMember.findFirst({
            where: { organizationId: activeCandidateOrg.id, userId: user.id },
            select: { role: true },
          });
          if (member || ownerMatch) {
            organization = activeCandidateOrg;
            activeOrgId = activeCandidateOrg.id;
            isOwner = ownerMatch;
            activeRole = ownerMatch
              ? Role.ADMIN
              : (member?.role as Role) || Role.MEMBER;
          }
        } else {
          organization = activeCandidateOrg;
          activeOrgId = activeCandidateOrg.id;
          isOwner = ownerMatch;
          activeRole = ownerMatch
            ? Role.ADMIN
            : (((legacyRole as Role) || Role.MEMBER) as Role);
        }
      }
    }

    if (!organization) {
      if (this.prisma.organizationMember?.findFirst) {
        const member = await this.prisma.organizationMember.findFirst({
          where: { userId: user.id },
          orderBy: getPreferredMembershipOrderBy(),
          select: { organizationId: true, role: true },
        });
        if (member) {
          const candidateOrg = await this.prisma.organization.findUnique({
            where: { id: member.organizationId },
            select: { ...ORG_SUMMARY_SELECT, deletedAt: true },
          });
          if (candidateOrg && !candidateOrg.deletedAt) {
            const { deletedAt: _deletedAt, ...activeCandidateOrg } =
              candidateOrg;
            activeOrgId = member.organizationId;
            organization = activeCandidateOrg;
            isOwner = Boolean(organization.ownerId === user.id);
            activeRole = isOwner ? Role.ADMIN : (member.role as Role);
          } else if (
            candidateOrg?.deletedAt &&
            typeof this.prisma.organizationMember?.findMany === "function" &&
            typeof this.prisma.organization?.findMany === "function"
          ) {
            const memberships = await this.prisma.organizationMember.findMany({
              where: { userId: user.id },
              orderBy: getPreferredMembershipOrderBy(),
              select: { organizationId: true, role: true },
            });
            const orgIds = memberships.map((m) => m.organizationId);
            if (orgIds.length > 0) {
              const activeOrgs = await this.prisma.organization.findMany({
                where: { id: { in: orgIds }, deletedAt: null },
                select: ORG_SUMMARY_SELECT,
              });
              const orgMap = new Map(activeOrgs.map((o) => [o.id, o]));
              for (const m of memberships) {
                const activeCandidateOrg = orgMap.get(m.organizationId);
                if (activeCandidateOrg) {
                  activeOrgId = m.organizationId;
                  organization = activeCandidateOrg;
                  isOwner = Boolean(organization.ownerId === user.id);
                  activeRole = isOwner ? Role.ADMIN : (m.role as Role);
                  break;
                }
              }
            }
          } else {
            activeOrgId = null;
          }
        }
      }
      if (!organization) {
        const owned = await this.prisma.organization.findFirst({
          where: { ownerId: user.id, deletedAt: null },
          orderBy: getPreferredOwnedOrgOrderBy(),
          select: ORG_SUMMARY_SELECT,
        });
        if (owned) {
          organization = owned;
          activeOrgId = owned.id;
          activeRole = Role.ADMIN;
          isOwner = true;
        }
      }
    }

    const orgOrder: NameDisplayOrder =
      organization?.nameDisplayOrder === "LAST_FIRST"
        ? "LAST_FIRST"
        : "FIRST_LAST";

    return {
      ...user,
      organizationId: activeOrgId,
      role: activeRole,
      name: formatUserDisplayName(user, orgOrder),
      preferredTimezone: user.preferredTimezone
        ? canonicalizeTimezone(user.preferredTimezone)
        : user.preferredTimezone,
      isOwner,
      organization: organization
        ? serializeOrganizationSummary(organization)
        : organization,
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateUserProfileSchema,
    requestedOrgId?: string | null,
  ) {
    const firstName = normalizeNameInput(dto.firstName);
    const lastName = normalizeNameInput(dto.lastName);

    if (!firstName || !lastName) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "First name and last name are required.",
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName,
        lastName,
        updatedAt: toInstant(),
      },
      select: { id: true },
    });

    await this.userSecurity?.logEvent(
      userId,
      USER_SECURITY_ACTIONS.ACCOUNT_PROFILE_UPDATED,
      "SUCCESS",
      { firstName, lastName },
    );

    return this.getProfile(userId, requestedOrgId);
  }

  async updatePreferences(
    userId: string,
    dto: UpdateUserPreferencesDto,
    requestedOrgId?: string | null,
  ) {
    const data: {
      preferredLanguage?: string | null;
      preferredTimezone?: string | null;
      updatedAt: Date;
    } = {
      updatedAt: toInstant(),
    };

    if (dto.preferredLanguage !== undefined) {
      data.preferredLanguage = dto.preferredLanguage;
    }
    if (dto.preferredTimezone !== undefined) {
      data.preferredTimezone = dto.preferredTimezone
        ? canonicalizeTimezone(dto.preferredTimezone)
        : null;
    }

    await this.prisma.user.update({
      where: { id: userId },
      data,
      select: { id: true },
    });

    this.events?.emit({
      type: "USER_PREFERENCES_CHANGED",
      targetUserId: userId,
    });

    return this.getProfile(userId, requestedOrgId);
  }

  private async deleteAvatarObjectQuietly(
    objectKey?: string | null,
  ): Promise<void> {
    if (!objectKey || !this.minioService) return;
    await this.minioService.deleteFile(objectKey).catch((err) => {
      this.logger.warn(
        `Failed to remove previous avatar '${objectKey}': ${String(err)}`,
      );
    });
  }

  private async assertCanViewUserAvatar(
    viewerId: string,
    targetUserId: string,
  ): Promise<void> {
    if (viewerId === targetUserId) return;

    const viewerOrgIds = new Set<string>();
    const memberships =
      typeof this.prisma.organizationMember?.findMany === "function"
        ? await this.prisma.organizationMember.findMany({
            where: { userId: viewerId, organization: { deletedAt: null } },
            select: { organizationId: true },
          })
        : [];
    for (const m of memberships) {
      if (m.organizationId) viewerOrgIds.add(m.organizationId);
    }

    const ownedOrgs =
      typeof this.prisma.organization?.findMany === "function"
        ? await this.prisma.organization.findMany({
            where: { ownerId: viewerId, deletedAt: null },
            select: { id: true },
          })
        : [];
    for (const o of ownedOrgs) {
      if (o.id) viewerOrgIds.add(o.id);
    }

    if (viewerOrgIds.size === 0) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "You do not have permission to view this avatar.",
      );
    }

    const orgIdList = Array.from(viewerOrgIds);
    const sharedMember =
      typeof this.prisma.organizationMember?.findFirst === "function"
        ? await this.prisma.organizationMember.findFirst({
            where: {
              userId: targetUserId,
              organizationId: { in: orgIdList },
              organization: { deletedAt: null },
            },
            select: { id: true },
          })
        : null;
    if (sharedMember) return;

    const sharedOwned =
      typeof this.prisma.organization?.findFirst === "function"
        ? await this.prisma.organization.findFirst({
            where: {
              ownerId: targetUserId,
              id: { in: orgIdList },
              deletedAt: null,
            },
            select: { id: true },
          })
        : null;
    if (sharedOwned) return;

    throw new AppForbiddenException(
      APP_ERROR_CODES.FORBIDDEN,
      "You do not have permission to view this avatar.",
    );
  }

  async uploadAvatar(
    userId: string,
    file: Express.Multer.File | undefined,
    requestedOrgId?: string | null,
  ) {
    const validated = validateUploadedAvatarFile(file);

    if (!this.minioService) {
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        "Storage service is unavailable",
      );
    }

    const currentUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarObjectKey: true },
    });
    if (!currentUser) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "User session expired or not found",
      );
    }

    let uploadResult: UploadResult;
    try {
      uploadResult = await this.minioService.uploadUserFile(
        file!,
        userId,
        "avatars",
        ALLOWED_LOGO_EXTENSIONS,
      );
    } catch (error) {
      if (error instanceof AppBadRequestException) {
        throw error;
      }
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_UPLOAD_FAILED,
        "Failed to upload user avatar to storage service",
      );
    }

    const now = toInstant();
    const avatarUrl = buildUploadedUserAvatarUrl(userId, now);

    await runInTransaction(this.prisma, async (tx) => {
      return tx.user.update({
        where: { id: userId },
        data: {
          avatarSource: "UPLOAD",
          avatarObjectKey: uploadResult.fileName,
          avatarMimeType: validated.mimeType,
          avatarUpdatedAt: now,
          avatarUrl,
          updatedAt: now,
        },
        select: { id: true },
      });
    }).catch(async (dbError) => {
      await this.deleteAvatarObjectQuietly(uploadResult.fileName);
      throw dbError;
    });

    if (
      currentUser.avatarObjectKey &&
      currentUser.avatarObjectKey !== uploadResult.fileName
    ) {
      await this.deleteAvatarObjectQuietly(currentUser.avatarObjectKey);
    }

    this.events?.emit({
      type: "USER_PREFERENCES_CHANGED",
      targetUserId: userId,
    });

    return this.getProfile(userId, requestedOrgId);
  }

  async updateAvatarSource(
    userId: string,
    source: "NONE" | "GRAVATAR",
    requestedOrgId?: string | null,
  ) {
    const currentUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, avatarObjectKey: true },
    });
    if (!currentUser) {
      throw new AppUnauthorizedException(
        APP_ERROR_CODES.USER_SESSION_EXPIRED,
        "User session expired or not found",
      );
    }

    const now = toInstant();
    const avatarUrl =
      source === "GRAVATAR" ? buildGravatarUrl(currentUser.email) : null;

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        avatarSource: source,
        avatarObjectKey: null,
        avatarMimeType: null,
        avatarUpdatedAt: now,
        avatarUrl,
        updatedAt: now,
      },
      select: { id: true },
    });

    if (currentUser.avatarObjectKey) {
      await this.deleteAvatarObjectQuietly(currentUser.avatarObjectKey);
    }

    this.events?.emit({
      type: "USER_PREFERENCES_CHANGED",
      targetUserId: userId,
    });

    return this.getProfile(userId, requestedOrgId);
  }

  async prepareUserAvatarStream(viewerId: string, targetUserId: string) {
    await this.assertCanViewUserAvatar(viewerId, targetUserId);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        avatarSource: true,
        avatarObjectKey: true,
        avatarMimeType: true,
      },
    });

    if (
      !targetUser ||
      targetUser.avatarSource !== "UPLOAD" ||
      !targetUser.avatarObjectKey
    ) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "User avatar not found",
      );
    }

    if (!this.minioService) {
      throw new AppServiceUnavailableException(
        APP_ERROR_CODES.DOCUMENT_RETRIEVE_FAILED,
        "Storage service is unavailable",
      );
    }

    const normalizedKey = this.minioService.extractObjectName(
      targetUser.avatarObjectKey,
    );
    const safeTargetId = targetUser.id.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (!normalizedKey.startsWith(`users/${safeTargetId}/avatars/`)) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "User avatar not found",
      );
    }

    const mimeType = resolveImageMimeType(
      normalizedKey,
      targetUser.avatarMimeType,
    );

    try {
      const stream = await this.minioService.getUserObjectStream(
        normalizedKey,
        targetUser.id,
      );
      return { stream, mimeType };
    } catch {
      throw new AppNotFoundException(
        APP_ERROR_CODES.DOCUMENT_NOT_FOUND,
        "User avatar not found",
      );
    }
  }

  async getMyPermissions(user: {
    id: string;
    role: Role;
    organizationId?: string | null;
    isOwner?: boolean;
  }) {
    if (this.permissionResolver) {
      const permissions = await this.permissionResolver.resolveAllPermissions(
        user.organizationId,
        user.role,
        user.isOwner ?? false,
      );
      return { permissions };
    }

    if (user.isOwner || user.role === Role.ADMIN) {
      return { permissions: Object.keys(PERMISSIONS) as Permission[] };
    }
    const permissions = (Object.keys(PERMISSIONS) as Permission[]).filter((p) =>
      hasPermission(user.role, p),
    );
    return { permissions };
  }
}
