import { z } from "zod";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { resolveDatabaseUrlFromEnv } from "./database-url.ts";

// Load root .env regardless of CWD (works from root, apps/api/, or deeper)
function findWorkspaceRoot(): string {
  let curr = process.cwd();
  while (curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, "pnpm-workspace.yaml"))) {
      return curr;
    }
    curr = path.dirname(curr);
  }
  return process.cwd();
}
const repoRoot = findWorkspaceRoot();
const rootEnvPath = path.resolve(repoRoot, ".env");
dotenv.config({ path: rootEnvPath });
dotenv.config();

const backendEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce
      .number()
      .int("PORT must be an integer")
      .min(1, "PORT must be between 1 and 65535")
      .max(65535, "PORT must be between 1 and 65535"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    JWT_SECRET: z
      .string()
      .min(
        16,
        "JWT_SECRET must be at least 16 characters for cryptographic security",
      ),
    ENCRYPTION_SECRET: z
      .string()
      .min(
        32,
        "ENCRYPTION_SECRET must be at least 32 characters for AES-256 security",
      ),
    FRONTEND_URL: z
      .string()
      .min(1, "FRONTEND_URL is required for CORS whitelist"),
    MINIO_ENDPOINT: z.string().min(1, "MINIO_ENDPOINT is required"),
    MINIO_PORT: z.coerce.number().int("MINIO_PORT must be an integer"),
    MINIO_USE_SSL: z
      .enum(["true", "false", "1", "0"])
      .transform((val) => val === "true" || val === "1"),
    MINIO_ACCESS_KEY: z.string().min(1, "MINIO_ACCESS_KEY is required"),
    MINIO_SECRET_KEY: z.string().min(1, "MINIO_SECRET_KEY is required"),
    MINIO_BUCKET_NAME: z.string().min(1, "MINIO_BUCKET_NAME is required"),
    MINIO_PUBLIC_URL: z
      .string()
      .min(1, "MINIO_PUBLIC_URL is required")
      .default("http://localhost:9000"),
    // Redis / Valkey Configuration
    REDIS_HOST: z.string().default("localhost"),
    REDIS_PORT: z.coerce
      .number()
      .int("REDIS_PORT must be an integer")
      .min(1, "REDIS_PORT must be between 1 and 65535")
      .max(65535, "REDIS_PORT must be between 1 and 65535")
      .default(6379),
    REDIS_PASSWORD: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().optional(),
    ),
    // System Email Configuration
    SYSTEM_EMAIL_PROVIDER: z.enum(["SIMULATED", "SMTP", "RESEND", "SENDGRID"]),
    SYSTEM_EMAIL_FROM_NAME: z
      .string()
      .min(1, "SYSTEM_EMAIL_FROM_NAME is required"),
    SYSTEM_EMAIL_FROM_EMAIL: z
      .string()
      .email("SYSTEM_EMAIL_FROM_EMAIL must be a valid email address"),
    SYSTEM_EMAIL_SMTP_HOST: z.string().default(""),
    SYSTEM_EMAIL_SMTP_PORT: z.coerce
      .number()
      .int("SYSTEM_EMAIL_SMTP_PORT must be an integer")
      .default(587),
    SYSTEM_EMAIL_SMTP_USER: z.string().default(""),
    SYSTEM_EMAIL_SMTP_PASS: z.string().default(""),
    SMTP_ALLOWED_PRIVATE_HOSTS: z.string().default(""),
    SYSTEM_EMAIL_RESEND_API_KEY: z.string().default(""),
    SYSTEM_EMAIL_SENDGRID_API_KEY: z.string().default(""),
    // Multi-Channel Webhook Configuration (Optional Global Fallback)
    WEBHOOK_PROVIDER: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.enum(["TELEGRAM", "DISCORD", "GENERIC"]).optional(),
    ),
    WEBHOOK_URL: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().url().optional(),
    ),
    WEBHOOK_SECRET_TOKEN: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().optional(),
    ),
    WEBHOOK_CHAT_ID: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().optional(),
    ),
    METRICS_TOKEN: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z
        .string()
        .min(32, "METRICS_TOKEN must be at least 32 characters")
        .optional(),
    ),
    SEED_DEMO_ON_BOOT: z
      .enum(["true", "false", "1", "0"])
      .default("false")
      .transform((val) => val === "true" || val === "1"),
    FORCE_HTTPS_REDIRECT: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z
        .enum(["true", "false", "1", "0"])
        .transform((val) => val === "true" || val === "1")
        .optional(),
    ),
    // Email Verification, Turnstile CAPTCHA & Anti-Abuse Pilot Guardrails
    REQUIRE_EMAIL_VERIFICATION: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z
        .enum(["true", "false", "1", "0"])
        .transform((val) => val === "true" || val === "1")
        .optional(),
    ),
    TURNSTILE_SITE_KEY: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().optional(),
    ),
    TURNSTILE_SECRET_KEY: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().optional(),
    ),
    MAX_OWNED_ORGS_PER_USER: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce.number().int().min(0).default(3),
    ),
    MAX_ORG_STORAGE_MB: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce.number().int().min(0).default(500),
    ),
    MAX_INVITE_EMAILS_PER_ORG_PER_DAY: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce.number().int().min(0).default(30),
    ),
    // Optional Centralized Error Tracking (Sentry / GlitchTip)
    SENTRY_DSN: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().url().optional(),
    ),
    SENTRY_WEB_DSN: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().url().optional(),
    ),
    SENTRY_ENVIRONMENT: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().optional(),
    ),
    SENTRY_RELEASE: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().optional(),
    ),
    SENTRY_TRACES_SAMPLE_RATE: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce.number().min(0).max(1).default(0),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && data.SEED_DEMO_ON_BOOT) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SEED_DEMO_ON_BOOT"],
        message:
          "SEED_DEMO_ON_BOOT cannot be true when NODE_ENV is 'production'",
      });
    }
    if (
      data.NODE_ENV === "production" &&
      data.SYSTEM_EMAIL_PROVIDER === "SIMULATED"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SYSTEM_EMAIL_PROVIDER"],
        message:
          "SYSTEM_EMAIL_PROVIDER cannot be 'SIMULATED' when NODE_ENV is 'production'",
      });
    }
    if (data.WEBHOOK_PROVIDER) {
      if (!data.WEBHOOK_URL || !data.WEBHOOK_URL.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["WEBHOOK_URL"],
          message: "WEBHOOK_URL is required when WEBHOOK_PROVIDER is set",
        });
      }
      if (data.WEBHOOK_PROVIDER === "TELEGRAM") {
        if (!data.WEBHOOK_CHAT_ID || !data.WEBHOOK_CHAT_ID.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["WEBHOOK_CHAT_ID"],
            message:
              "WEBHOOK_CHAT_ID is required when WEBHOOK_PROVIDER is 'TELEGRAM'",
          });
        }
      }
    }

    if (data.SYSTEM_EMAIL_PROVIDER === "SMTP") {
      if (!data.SYSTEM_EMAIL_SMTP_HOST.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SYSTEM_EMAIL_SMTP_HOST"],
          message:
            "SYSTEM_EMAIL_SMTP_HOST is required when SYSTEM_EMAIL_PROVIDER is 'SMTP'",
        });
      }
      if (!data.SYSTEM_EMAIL_SMTP_USER.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SYSTEM_EMAIL_SMTP_USER"],
          message:
            "SYSTEM_EMAIL_SMTP_USER is required when SYSTEM_EMAIL_PROVIDER is 'SMTP'",
        });
      }
      if (!data.SYSTEM_EMAIL_SMTP_PASS.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SYSTEM_EMAIL_SMTP_PASS"],
          message:
            "SYSTEM_EMAIL_SMTP_PASS is required when SYSTEM_EMAIL_PROVIDER is 'SMTP'",
        });
      }
    } else if (data.SYSTEM_EMAIL_PROVIDER === "RESEND") {
      if (!data.SYSTEM_EMAIL_RESEND_API_KEY.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SYSTEM_EMAIL_RESEND_API_KEY"],
          message:
            "SYSTEM_EMAIL_RESEND_API_KEY is required when SYSTEM_EMAIL_PROVIDER is 'RESEND'",
        });
      }
    } else if (data.SYSTEM_EMAIL_PROVIDER === "SENDGRID") {
      if (!data.SYSTEM_EMAIL_SENDGRID_API_KEY.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SYSTEM_EMAIL_SENDGRID_API_KEY"],
          message:
            "SYSTEM_EMAIL_SENDGRID_API_KEY is required when SYSTEM_EMAIL_PROVIDER is 'SENDGRID'",
        });
      }
    }

    const hasTurnstileSiteKey = Boolean(data.TURNSTILE_SITE_KEY);
    const hasTurnstileSecretKey = Boolean(data.TURNSTILE_SECRET_KEY);
    if (hasTurnstileSiteKey !== hasTurnstileSecretKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [
          hasTurnstileSiteKey ? "TURNSTILE_SECRET_KEY" : "TURNSTILE_SITE_KEY",
        ],
        message:
          "TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must both be set when enabling Turnstile.",
      });
    }
  });

export type BackendEnv = Omit<
  z.infer<typeof backendEnvSchema>,
  "REQUIRE_EMAIL_VERIFICATION"
> & {
  REQUIRE_EMAIL_VERIFICATION: boolean;
};

const rawPort = process.env.BACKEND_PORT || process.env.PORT || "3001";
const rawPublicPort = process.env.GATEWAY_PORT || process.env.FRONTEND_PORT;
const rawMinioPort = process.env.MINIO_PORT;
const rawRedisPort = process.env.REDIS_PORT;

const databaseUrl = resolveDatabaseUrlFromEnv(process.env);

let frontendUrl = process.env.FRONTEND_URL || "";
if (rawPublicPort && frontendUrl.includes("localhost:")) {
  frontendUrl = frontendUrl.replace(
    /localhost:\d+/,
    `localhost:${rawPublicPort}`,
  );
} else if (rawPublicPort && frontendUrl.includes("127.0.0.1:")) {
  frontendUrl = frontendUrl.replace(
    /127.0.0.1:\d+/,
    `127.0.0.1:${rawPublicPort}`,
  );
}

const rawMinioUseSsl =
  process.env.MINIO_USE_SSL === "true" || process.env.MINIO_USE_SSL === "1";
const minioEndpoint = process.env.MINIO_ENDPOINT?.trim() || "localhost";
const minioPort = rawMinioPort || "9000";
let minioPublicUrl = process.env.MINIO_PUBLIC_URL?.trim() || "";
if (!minioPublicUrl) {
  minioPublicUrl = `${rawMinioUseSsl ? "https" : "http"}://${minioEndpoint}:${minioPort}`;
} else if (rawMinioPort && minioPublicUrl.includes("localhost:")) {
  minioPublicUrl = minioPublicUrl.replace(
    /localhost:\d+/,
    `localhost:${rawMinioPort}`,
  );
} else if (rawMinioPort && minioPublicUrl.includes("127.0.0.1:")) {
  minioPublicUrl = minioPublicUrl.replace(
    /127.0.0.1:\d+/,
    `127.0.0.1:${rawMinioPort}`,
  );
}

const envInput = {
  ...process.env,
  PORT: rawPort,
  ...(rawRedisPort ? { REDIS_PORT: rawRedisPort } : {}),
  ...(databaseUrl ? { DATABASE_URL: databaseUrl } : {}),
  ...(frontendUrl ? { FRONTEND_URL: frontendUrl } : {}),
  ...(rawMinioPort ? { MINIO_PORT: rawMinioPort } : {}),
  ...(minioPublicUrl ? { MINIO_PUBLIC_URL: minioPublicUrl } : {}),
};

const parsed = backendEnvSchema.safeParse(envInput);

if (!parsed.success) {
  console.error(
    "\n===========================================================",
  );
  console.error(
    "❌ CRITICAL CONFIGURATION ERROR: Invalid / Missing Environment!",
  );
  console.error("===========================================================");
  console.error("The following errors were detected in .env:\n");

  const formattedErrors = parsed.error.format();
  for (const [key, val] of Object.entries(formattedErrors)) {
    if (key === "_errors") continue;
    const errObj = val as { _errors: string[] };
    if (errObj?._errors?.length) {
      console.error(`  - ${key}: ${errObj._errors.join(", ")}`);
    }
  }

  console.error(
    "\nPlease check your .env (refer to .env.example) and populate all required variables.",
  );
  console.error(
    "===========================================================\n",
  );
  process.exit(1);
}

export const env: BackendEnv = {
  ...parsed.data,
  REQUIRE_EMAIL_VERIFICATION:
    parsed.data.REQUIRE_EMAIL_VERIFICATION ??
    parsed.data.NODE_ENV === "production",
};
export const backendEnv: BackendEnv = env;
export { backendEnvSchema };
