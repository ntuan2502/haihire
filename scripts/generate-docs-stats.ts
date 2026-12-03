#!/usr/bin/env tsx
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseEnvKeys } from "./check-env-sync.ts";

export const statsDocument = "docs/PROJECT_METRICS.md";
export const statsBlockPattern =
  /<!-- STATS:START -->[\s\S]*?<!-- STATS:END -->/;

export interface RepoStats {
  models: number;
  enums: number;
  migrations: number;
  rlsTables: number;
  modules: number;
  tenantScopedModules: number;
  controllers: number;
  restRoutes: number;
  sseRoutes: number;
  errorCodes: number;
  permissions: number;
  sseEvents: number;
  e2eFiles: number;
  e2eTests: number;
  ciGatesCount: number;
  prometheusAlertRules: number;
  envKeysCount: number;
  agentSkills: number;
  preReleasePackages: string[];
}

function resolveWorkspaceRoot(explicitRoot?: string): string {
  if (explicitRoot) return explicitRoot;
  let curr = process.cwd();
  while (curr && curr !== resolve(curr, "..")) {
    if (existsSync(join(curr, "pnpm-workspace.yaml"))) return curr;
    curr = resolve(curr, "..");
  }
  return resolve(import.meta.dirname, "..");
}

export function detectPreReleasePackages(explicitRoot?: string): string[] {
  const root = resolveWorkspaceRoot(explicitRoot);
  const manifestPaths = [
    join(root, "package.json"),
    join(root, "apps", "api", "package.json"),
    join(root, "apps", "web", "package.json"),
    join(root, "packages", "shared", "package.json"),
  ];

  const packages = new Set<string>();

  for (const p of manifestPaths) {
    if (!existsSync(p)) continue;
    try {
      const pkg = JSON.parse(readFileSync(p, "utf-8"));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      for (const [name, version] of Object.entries(deps)) {
        if (
          typeof version === "string" &&
          /-(rc|beta|alpha)\b/i.test(version)
        ) {
          packages.add(`${name}@${version}`);
        }
      }
    } catch {
      // ignore parse error
    }
  }

  const workspaceFile = join(root, "pnpm-workspace.yaml");
  if (existsSync(workspaceFile)) {
    const content = readFileSync(workspaceFile, "utf-8");
    const regex =
      /^\s*["']?([@a-zA-Z0-9/_-]+)["']?:\s*["']([^"']*-(?:rc|beta|alpha)[^"']*)["']/gm;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      if (match[1] && match[2]) {
        packages.add(`${match[1]}@${match[2]}`);
      }
    }
  }

  return Array.from(packages).sort();
}

function readOptionalFile(filePath: string): string | null {
  return existsSync(filePath) ? readFileSync(filePath, "utf-8") : null;
}

function getMigrationDirs(migrationsDir: string): string[] {
  if (!existsSync(migrationsDir)) return [];
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(migrationsDir, entry.name, "migration.sql")),
    )
    .map((entry) => entry.name)
    .sort();
}

function countRlsTables(migrationsDir: string, dirs: string[]): number {
  const rlsTables = new Set<string>();

  for (const dir of dirs) {
    const sql = readFileSync(
      join(migrationsDir, dir, "migration.sql"),
      "utf-8",
    );

    for (const match of sql.matchAll(
      /ALTER TABLE\s+(?:IF EXISTS\s+)?"?([a-zA-Z0-9_]+)"?\s+RENAME TO\s+"?([a-zA-Z0-9_]+)"?/gi,
    )) {
      if (rlsTables.has(match[1])) {
        rlsTables.delete(match[1]);
        rlsTables.add(match[2]);
      }
    }

    for (const match of sql.matchAll(
      /ALTER TABLE\s+(?:IF EXISTS\s+)?"?([a-zA-Z0-9_]+)"?\s+DISABLE ROW LEVEL SECURITY/gi,
    )) {
      rlsTables.delete(match[1]);
    }

    for (const match of sql.matchAll(
      /DROP TABLE\s+(?:IF EXISTS\s+)?"?([a-zA-Z0-9_]+)"?/gi,
    )) {
      rlsTables.delete(match[1]);
    }

    for (const match of sql.matchAll(
      /ALTER TABLE\s+"?([a-zA-Z0-9_]+)"?\s+FORCE ROW LEVEL SECURITY/gi,
    )) {
      rlsTables.add(match[1]);
    }

    if (/FORCE ROW LEVEL SECURITY/i.test(sql)) {
      for (const arrayMatch of sql.matchAll(/ARRAY\s*\[([\s\S]*?)\]/gi)) {
        for (const item of arrayMatch[1].matchAll(/'([a-zA-Z0-9_]+)'/g)) {
          rlsTables.add(item[1]);
        }
      }
    }
  }

  return rlsTables.size;
}

function countQuotedArrayItems(filePath: string, exportName: string): number {
  const source = readOptionalFile(filePath);
  if (!source) return 0;
  const block = source.match(
    new RegExp(`export const ${exportName}\\s*=\\s*\\[([\\s\\S]*?)\\]`),
  )?.[1];
  return block ? [...block.matchAll(/["']([^"']+)["']/g)].length : 0;
}

function countErrorCodes(filePath: string): number {
  const source = readOptionalFile(filePath);
  if (!source) return 0;
  const block = source.match(
    /export const APP_ERROR_CODES\s*=\s*\{([\s\S]*?)\}\s*as const/,
  )?.[1];
  return block
    ? [...block.matchAll(/^\s+[A-Z][A-Z0-9_]*\s*:\s*"[A-Z0-9_]+"/gm)].length
    : 0;
}

function countPermissionLiterals(filePath: string): number {
  const source = readOptionalFile(filePath);
  if (!source) return 0;
  const block = source.match(/export type Permission\s*=([\s\S]*?);/)?.[1];
  return block ? [...block.matchAll(/\|\s*"[^"]+"/g)].length : 0;
}

function countPrometheusAlertRules(filePath: string): number {
  const source = readOptionalFile(filePath);
  return source ? [...source.matchAll(/^\s*-\s+alert:\s+/gm)].length : 0;
}

function countAgentSkills(skillsDir: string): number {
  if (!existsSync(skillsDir)) return 0;
  return readdirSync(skillsDir, { withFileTypes: true }).filter(
    (entry) =>
      entry.isDirectory() &&
      existsSync(join(skillsDir, entry.name, "SKILL.md")),
  ).length;
}

export function collectRepoStats(explicitRoot?: string): RepoStats {
  const root = resolveWorkspaceRoot(explicitRoot);
  const api = join(root, "apps", "api", "src");
  const schema = readFileSync(join(api, "prisma/schema.prisma"), "utf-8");
  const appModule = readFileSync(join(api, "app.module.ts"), "utf-8");
  const imports = appModule.match(/^  imports: \[([\s\S]*?)^  \],/m)?.[1];
  if (!imports) throw new Error("Cannot locate AppModule imports");

  const controllers = readdirSync(api, { recursive: true, encoding: "utf-8" })
    .filter((p) => p.endsWith(".controller.ts"))
    .map((p) => readFileSync(join(api, p), "utf-8"))
    .filter((source) => /^@Controller\(/m.test(source));

  const e2eDir = join(root, "apps", "web", "tests", "e2e");
  const e2eFiles = readdirSync(e2eDir).filter((name) =>
    name.endsWith(".spec.ts"),
  );
  const e2eTests = e2eFiles.reduce((total, name) => {
    const source = readFileSync(join(e2eDir, name), "utf-8");
    return total + [...source.matchAll(/^\s*(?:it|test)\s*\(/gm)].length;
  }, 0);

  const envKeys = parseEnvKeys(resolve(root, ".env.example"));
  if (!envKeys) throw new Error("Cannot read .env.example");

  const migrationsDir = join(api, "prisma", "migrations");
  const migrationDirs = getMigrationDirs(migrationsDir);
  const sharedSrc = join(root, "packages", "shared", "src");

  return {
    models: [...schema.matchAll(/^model\s+/gm)].length,
    enums: [...schema.matchAll(/^enum\s+/gm)].length,
    migrations: migrationDirs.length,
    rlsTables: countRlsTables(migrationsDir, migrationDirs),
    modules: [...imports.matchAll(/^    \w+Module,\s*$/gm)].length,
    tenantScopedModules: countQuotedArrayItems(
      join(root, "scripts", "tenant-scoping.config.ts"),
      "TENANT_SCOPED_MODULES",
    ),
    controllers: controllers.length,
    restRoutes: controllers.reduce(
      (total, source) =>
        total +
        [
          ...source.matchAll(
            /^\s+@(?:Get|Post|Put|Patch|Delete|Head|Options|All)\(/gm,
          ),
        ].length,
      0,
    ),
    sseRoutes: controllers.reduce(
      (total, source) => total + [...source.matchAll(/^\s+@Sse\(/gm)].length,
      0,
    ),
    errorCodes: countErrorCodes(join(sharedSrc, "errors.ts")),
    permissions: countPermissionLiterals(join(sharedSrc, "permissions.ts")),
    sseEvents: countQuotedArrayItems(
      join(sharedSrc, "events.ts"),
      "APP_EVENT_TYPES",
    ),
    e2eFiles: e2eFiles.length,
    e2eTests,
    ciGatesCount: [
      ...readFileSync(join(root, "scripts", "check-all.ts"), "utf-8").matchAll(
        /^\s+name: "CI Gate [0-9a-z]+:/gim,
      ),
    ].length,
    prometheusAlertRules: countPrometheusAlertRules(
      join(root, "monitoring", "prometheus", "alert-rules.yml"),
    ),
    envKeysCount: envKeys.size,
    agentSkills: countAgentSkills(join(root, ".agents", "skills")),
    preReleasePackages: detectPreReleasePackages(root),
  };
}

export function generateStatsMarkdown(stats: RepoStats): string {
  return `<!-- STATS:START -->
| Metric | Count |
| --- | ---: |
| Prisma models | ${stats.models} |
| Prisma enums | ${stats.enums} |
| Prisma SQL migrations | ${stats.migrations} |
| PostgreSQL FORCE RLS tables | ${stats.rlsTables} |
| Project modules registered directly in AppModule | ${stats.modules} |
| Tenant-scoped backend modules | ${stats.tenantScopedModules} |
| Backend controllers | ${stats.controllers} |
| API endpoints | ${stats.restRoutes + stats.sseRoutes} (${stats.restRoutes} REST + ${stats.sseRoutes} SSE) |
| Shared APP_ERROR_CODES | ${stats.errorCodes} |
| RBAC permissions | ${stats.permissions} |
| SSE AppEventTypes | ${stats.sseEvents} |
| Playwright spec files | ${stats.e2eFiles} |
| Playwright test declarations | ${stats.e2eTests} |
| CI gates defined in check-all | ${stats.ciGatesCount} |
| Prometheus alert rules | ${stats.prometheusAlertRules} |
| Keys in the local environment template | ${stats.envKeysCount} |
| HaiHire agent skills | ${stats.agentSkills} |
| Pre-release dependency declarations | ${stats.preReleasePackages.length} |
<!-- STATS:END -->`;
}

export function runStatsCli(explicitRoot?: string): void {
  const root = resolveWorkspaceRoot(explicitRoot);
  const stats = collectRepoStats(root);
  const block = generateStatsMarkdown(stats);
  const statsDocPath = resolve(root, statsDocument);

  if (process.argv.includes("--write")) {
    const content = readFileSync(statsDocPath, "utf-8");
    if (!statsBlockPattern.test(content)) {
      throw new Error(`Missing stats block in ${statsDocPath}`);
    }
    writeFileSync(
      statsDocPath,
      content.replace(statsBlockPattern, block),
      "utf-8",
    );
    console.log(`Updated metrics in ${statsDocPath}`);
  } else {
    console.log(JSON.stringify(stats, null, 2));
    console.log(block);
  }
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("generate-docs-stats.ts")
) {
  runStatsCli();
}
