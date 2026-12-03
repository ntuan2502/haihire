import { afterEach, describe, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  collectRepoStats,
  detectPreReleasePackages,
  generateStatsMarkdown,
  runStatsCli,
  statsBlockPattern,
} from "../generate-docs-stats.ts";

describe("generate-docs-stats", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("collects positive live metrics and generates matching markdown stats block", () => {
    const stats = collectRepoStats();
    expect(stats.models).toBeGreaterThanOrEqual(20);
    expect(stats.enums).toBeGreaterThanOrEqual(10);
    expect(stats.migrations).toBeGreaterThanOrEqual(20);
    expect(stats.rlsTables).toBeGreaterThanOrEqual(25);
    expect(stats.tenantScopedModules).toBeGreaterThanOrEqual(10);
    expect(stats.errorCodes).toBeGreaterThanOrEqual(70);
    expect(stats.permissions).toBeGreaterThanOrEqual(35);
    expect(stats.sseEvents).toBeGreaterThanOrEqual(15);
    expect(stats.prometheusAlertRules).toBeGreaterThanOrEqual(15);
    expect(stats.agentSkills).toBeGreaterThanOrEqual(10);
    expect(stats.e2eFiles).toBeGreaterThanOrEqual(10);
    expect(stats.e2eTests).toBeGreaterThanOrEqual(50);

    const md = generateStatsMarkdown(stats);
    expect(statsBlockPattern.test(md)).toBe(true);
    expect(md).toContain(`| Prisma SQL migrations | ${stats.migrations} |`);
    expect(md).toContain(
      `| PostgreSQL FORCE RLS tables | ${stats.rlsTables} |`,
    );
    expect(md).toContain(
      `| Tenant-scoped backend modules | ${stats.tenantScopedModules} |`,
    );
    expect(md).toContain(`| Shared APP_ERROR_CODES | ${stats.errorCodes} |`);
    expect(md).toContain(`| RBAC permissions | ${stats.permissions} |`);
    expect(md).toContain(`| SSE AppEventTypes | ${stats.sseEvents} |`);
    expect(md).toContain(`| Playwright spec files | ${stats.e2eFiles} |`);
    expect(md).toContain(
      `| Playwright test declarations | ${stats.e2eTests} |`,
    );
    expect(md).toContain(
      `| Prometheus alert rules | ${stats.prometheusAlertRules} |`,
    );
    expect(md).toContain(`| HaiHire agent skills | ${stats.agentSkills} |`);
  });

  it("parses extended migrations, RLS, shared contracts, alerts, and skills deterministically", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-stats-extended-"));
    tempDirs.push(root);
    mkdirSync(
      join(root, "apps", "api", "src", "prisma", "migrations", "001_init"),
      {
        recursive: true,
      },
    );
    mkdirSync(
      join(root, "apps", "api", "src", "prisma", "migrations", "002_next"),
      {
        recursive: true,
      },
    );
    mkdirSync(join(root, "apps", "web", "tests", "e2e"), { recursive: true });
    mkdirSync(join(root, "packages", "shared", "src"), { recursive: true });
    mkdirSync(join(root, "monitoring", "prometheus"), { recursive: true });
    mkdirSync(join(root, "scripts"), { recursive: true });
    mkdirSync(join(root, ".agents", "skills", "skill-a"), { recursive: true });
    mkdirSync(join(root, ".agents", "skills", "skill-b"), { recursive: true });

    writeFileSync(
      join(root, "apps", "api", "src", "prisma", "schema.prisma"),
      "model Job {}\n",
    );
    writeFileSync(
      join(root, "apps", "api", "src", "app.module.ts"),
      "export class AppModule {\n  imports: [\n    JobsModule,\n  ],\n}\n",
    );
    writeFileSync(
      join(
        root,
        "apps",
        "api",
        "src",
        "prisma",
        "migrations",
        "001_init",
        "migration.sql",
      ),
      [
        "DO $$ DECLARE tbl text; rls_tables text[] := ARRAY['job', 'candidate']; BEGIN",
        "  FOREACH tbl IN ARRAY rls_tables LOOP",
        "    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);",
        "  END LOOP;",
        "END $$;",
      ].join("\n"),
    );
    writeFileSync(
      join(
        root,
        "apps",
        "api",
        "src",
        "prisma",
        "migrations",
        "002_next",
        "migration.sql",
      ),
      [
        'ALTER TABLE "candidate" RENAME TO "applicant";',
        'ALTER TABLE "application" FORCE ROW LEVEL SECURITY;',
      ].join("\n"),
    );
    writeFileSync(
      join(root, "scripts", "tenant-scoping.config.ts"),
      'export const TENANT_SCOPED_MODULES = ["jobs", "candidates", "applications"];\n',
    );
    writeFileSync(
      join(root, "packages", "shared", "src", "errors.ts"),
      'export const APP_ERROR_CODES = {\n  A: "A",\n  B: "B",\n} as const;\n',
    );
    writeFileSync(
      join(root, "packages", "shared", "src", "permissions.ts"),
      'export type Permission =\n  | "job:view"\n  | "job:create"\n  | "job:update"\n  | "job:delete";\n',
    );
    writeFileSync(
      join(root, "packages", "shared", "src", "events.ts"),
      'export const APP_EVENT_TYPES = [\n  "CONNECTED",\n  "HEARTBEAT",\n] as const;\n',
    );
    writeFileSync(
      join(root, "monitoring", "prometheus", "alert-rules.yml"),
      "groups:\n  - name: g\n    rules:\n      - alert: A\n      - alert: B\n      - alert: C\n",
    );
    writeFileSync(
      join(root, ".agents", "skills", "skill-a", "SKILL.md"),
      "# A\n",
    );
    writeFileSync(
      join(root, ".agents", "skills", "skill-b", "SKILL.md"),
      "# B\n",
    );
    writeFileSync(
      join(root, "scripts", "check-all.ts"),
      '  name: "CI Gate 1: Test"\n',
    );
    writeFileSync(join(root, ".env.example"), "PORT=3001\n");

    const stats = collectRepoStats(root);
    expect(stats.migrations).toBe(2);
    expect(stats.rlsTables).toBe(3); // job, applicant, application
    expect(stats.tenantScopedModules).toBe(3);
    expect(stats.errorCodes).toBe(2);
    expect(stats.permissions).toBe(4);
    expect(stats.sseEvents).toBe(2);
    expect(stats.prometheusAlertRules).toBe(3);
    expect(stats.agentSkills).toBe(2);
  });

  it("detects pre-release package declarations from manifests and pnpm-workspace.yaml", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-stats-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ dependencies: { foo: "^1.0.0-rc.1", bar: "^2.0.0" } }),
    );
    writeFileSync(
      join(root, "pnpm-workspace.yaml"),
      'catalog:\n  baz: "3.0.0-beta.2"\n',
    );

    expect(detectPreReleasePackages(root)).toEqual([
      "baz@3.0.0-beta.2",
      "foo@^1.0.0-rc.1",
    ]);
  });

  it("writes docs/PROJECT_METRICS.md relative to discovered explicit root", () => {
    const root = mkdtempSync(join(tmpdir(), "haihire-stats-write-"));
    tempDirs.push(root);
    mkdirSync(join(root, "apps", "api", "src", "prisma"), { recursive: true });
    mkdirSync(join(root, "apps", "web", "tests", "e2e"), { recursive: true });
    mkdirSync(join(root, "scripts"), { recursive: true });
    mkdirSync(join(root, "docs"), { recursive: true });

    writeFileSync(
      join(root, "apps", "api", "src", "prisma", "schema.prisma"),
      "model Job {}\n",
    );
    writeFileSync(
      join(root, "apps", "api", "src", "app.module.ts"),
      "export class AppModule {\n  imports: [\n    JobsModule,\n  ],\n}\n",
    );
    writeFileSync(
      join(root, "scripts", "check-all.ts"),
      'name: "CI Gate 1: Test"\n',
    );
    writeFileSync(join(root, ".env.example"), "PORT=3001\n");
    writeFileSync(
      join(root, "docs", "PROJECT_METRICS.md"),
      "# Metrics\n<!-- STATS:START -->\nold\n<!-- STATS:END -->\n",
    );

    const prevArgv = process.argv;
    process.argv = ["node", "generate-docs-stats.ts", "--write"];
    try {
      runStatsCli(root);
    } finally {
      process.argv = prevArgv;
    }

    const updated = readFileSync(
      join(root, "docs", "PROJECT_METRICS.md"),
      "utf-8",
    );
    expect(updated).toContain("| Prisma models | 1 |");
    expect(updated).not.toContain("\nold\n");
  });
});
