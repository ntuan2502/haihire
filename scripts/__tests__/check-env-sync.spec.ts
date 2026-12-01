import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  auditComposeTemplateCoverage,
  extractComposeVariableDetails,
  parseDocumentedEnvKeys,
  parseEnvKeys,
  runEnvSyncAudit,
  scanCodebaseEnvVariables,
} from "../check-env-sync";

describe("check-env-sync helpers", () => {
  it("distinguishes active keys from commented optional overrides", () => {
    const dir = mkdtempSync(join(tmpdir(), "haihire-env-sync-"));
    try {
      const envFile = join(dir, ".env.example");
      writeFileSync(
        envFile,
        [
          "# Comment header",
          "NODE_ENV=development",
          "# Optional overrides",
          "# DATABASE_URL=",
          "# SYSTEM_EMAIL_SMTP_HOST=smtp.example.com",
          "# just a prose comment = ignored",
        ].join("\n"),
      );

      const active = parseEnvKeys(envFile);
      const documented = parseDocumentedEnvKeys(envFile);

      expect(Array.from(active ?? [])).toEqual(["NODE_ENV"]);
      expect(Array.from(documented ?? [])).toEqual([
        "NODE_ENV",
        "DATABASE_URL",
        "SYSTEM_EMAIL_SMTP_HOST",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("separates required vs defaulted variables in docker-compose files", () => {
    const dir = mkdtempSync(join(tmpdir(), "haihire-compose-vars-"));
    try {
      const composeFile = join(dir, "docker-compose.yml");
      writeFileSync(
        composeFile,
        [
          "services:",
          "  api:",
          "    environment:",
          "      DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD:?missing}@postgres:5432/${POSTGRES_DB:-haihire}",
          "      REDIS_HOST: ${REDIS_HOST:-redis}",
          "      PORT: $BACKEND_PORT",
          "      SHELL_ESC: $${REDIS_PASSWORD}",
        ].join("\n"),
      );

      const details = extractComposeVariableDetails(composeFile);

      expect(Array.from(details.required).sort()).toEqual([
        "BACKEND_PORT",
        "POSTGRES_PASSWORD",
        "POSTGRES_USER",
      ]);
      expect(Array.from(details.defaulted).sort()).toEqual([
        "POSTGRES_DB",
        "REDIS_HOST",
      ]);
      expect(details.all.has("REDIS_PASSWORD")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("scans E2E/integration test files for process.env usage and audits compose templates", () => {
    const dir = mkdtempSync(join(tmpdir(), "haihire-env-e2e-scan-"));
    try {
      mkdirSync(join(dir, "apps", "web", "tests", "e2e"), { recursive: true });
      mkdirSync(join(dir, "apps", "api", "test"), { recursive: true });
      writeFileSync(
        join(dir, "apps", "web", "tests", "e2e", "sample.spec.ts"),
        'const x = process.env.E2E_CUSTOM_FLAG || "false";\n',
      );
      writeFileSync(
        join(dir, "apps", "api", "test", "sample.e2e-spec.ts"),
        'const y = process.env.API_TEST_CUSTOM || "ok";\n',
      );
      writeFileSync(
        join(dir, "docker-compose.yml"),
        "services:\n  api:\n    environment:\n      PORT: ${BACKEND_PORT:-3001}\n",
      );
      writeFileSync(join(dir, ".env.example"), "# BACKEND_PORT=3001\n");

      const { usedVars } = scanCodebaseEnvVariables(dir);
      expect(usedVars.has("E2E_CUSTOM_FLAG")).toBe(true);
      expect(usedVars.has("API_TEST_CUSTOM")).toBe(true);
      expect(
        auditComposeTemplateCoverage("docker-compose.yml", ".env.example", dir),
      ).toBe(true);

      writeFileSync(join(dir, ".env.example"), "NODE_ENV=development\n");
      expect(
        auditComposeTemplateCoverage("docker-compose.yml", ".env.example", dir),
      ).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("passes full workspace env sync audit including docker-compose.yml parity", () => {
    expect(runEnvSyncAudit()).toBe(true);
  });

  it("excludes API unit specs even when checkout directory contains 'tests' and includes plain .spec.ts under apps/api/test", () => {
    const outer = mkdtempSync(join(tmpdir(), "haihire-contests-"));
    const root = join(outer, "contests", "work");
    try {
      mkdirSync(join(root, "apps", "api", "src", "jobs"), { recursive: true });
      mkdirSync(join(root, "apps", "api", "test"), { recursive: true });
      writeFileSync(
        join(root, "apps", "api", "src", "jobs", "jobs.service.spec.ts"),
        "const x = process.env.UNIT_SPEC_ONLY_VAR;\n",
      );
      writeFileSync(
        join(root, "apps", "api", "test", "plain.spec.ts"),
        "const y = process.env.INTEGRATION_TEST_ONLY_VAR;\n",
      );

      const { usedVars } = scanCodebaseEnvVariables(root);
      expect(usedVars.has("UNIT_SPEC_ONLY_VAR")).toBe(false);
      expect(usedVars.has("INTEGRATION_TEST_ONLY_VAR")).toBe(true);
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }
  });
});
