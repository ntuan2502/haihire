import fs from "node:fs";
import path from "node:path";
import type { AuditOccurrence, GroupedFinding } from "./detectors.ts";
import type { DeviceProfile, Severity } from "./profiles.ts";

const SEVERITY_RANK: Record<Severity, number> = { P0: 0, P1: 1, P2: 2 };

export function deduplicateFindings(
  occurrences: AuditOccurrence[],
): GroupedFinding[] {
  const map = new Map<string, GroupedFinding>();
  for (const occ of occurrences) {
    const key = `${occ.finding.severity}::${occ.finding.type}::${occ.routeId}::${occ.scenario}`;
    const existing = map.get(key);
    const combo = `${occ.deviceId} (${occ.locale}/${occ.theme})`;
    const measure = occ.finding.measurePx ?? 0;
    if (!existing) {
      map.set(key, {
        key,
        severity: occ.finding.severity,
        type: occ.finding.type,
        routeId: occ.routeId,
        path: occ.path,
        scenario: occ.scenario,
        testCase: occ.testCase,
        worstMeasurePx: measure,
        sampleDetail: occ.finding.detail,
        sampleSelector: occ.finding.selectorHint,
        affectedDevices: [occ.deviceId],
        affectedCombos: [combo],
        occurrenceCount: 1,
        screenshotPath: occ.screenshotPath,
      });
    } else {
      existing.occurrenceCount += 1;
      if (!existing.affectedDevices.includes(occ.deviceId))
        existing.affectedDevices.push(occ.deviceId);
      if (!existing.affectedCombos.includes(combo))
        existing.affectedCombos.push(combo);
      if (measure > existing.worstMeasurePx) {
        existing.worstMeasurePx = measure;
        existing.sampleDetail = occ.finding.detail;
        existing.sampleSelector = occ.finding.selectorHint;
        if (occ.screenshotPath) existing.screenshotPath = occ.screenshotPath;
      } else if (!existing.screenshotPath && occ.screenshotPath) {
        existing.screenshotPath = occ.screenshotPath;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    if (b.occurrenceCount !== a.occurrenceCount)
      return b.occurrenceCount - a.occurrenceCount;
    return b.worstMeasurePx - a.worstMeasurePx;
  });
}

export interface DeviceSummaryRow {
  deviceId: string;
  label: string;
  viewport: string;
  checksRun: number;
  p0Count: number;
  p1Count: number;
  p2Count: number;
}

export function buildDeviceSummary(
  profiles: readonly DeviceProfile[],
  checksByDevice: Map<string, number>,
  occurrences: AuditOccurrence[],
): DeviceSummaryRow[] {
  return profiles.map((p) => {
    const devOcc = occurrences.filter((o) => o.deviceId === p.id);
    return {
      deviceId: p.id,
      label: p.label,
      viewport: `${p.width}x${p.height} (DPR ${p.deviceScaleFactor})`,
      checksRun: checksByDevice.get(p.id) ?? 0,
      p0Count: devOcc.filter((o) => o.finding.severity === "P0").length,
      p1Count: devOcc.filter((o) => o.finding.severity === "P1").length,
      p2Count: devOcc.filter((o) => o.finding.severity === "P2").length,
    };
  });
}

export interface AuditHealthTelemetry {
  rateLimitRetries: number;
  authRedirects: number;
  navigationFailures: number;
  http5xxCount: number;
  scenariosActivated: number;
  scenariosTotal: number;
  skippedRoutes: string[];
  skippedScenarios: string[];
}

export function writeMarkdownSummary(
  outDir: string,
  meta: {
    baseUrl: string;
    totalCombos: number;
    totalChecks: number;
    durationSec: number;
    health?: AuditHealthTelemetry;
  },
  deviceRows: DeviceSummaryRow[],
  grouped: GroupedFinding[],
): string {
  const p0Groups = grouped.filter((g) => g.severity === "P0");
  const p1Groups = grouped.filter((g) => g.severity === "P1");
  const p2Groups = grouped.filter((g) => g.severity === "P2");

  const lines: string[] = [
    "# Device Layout Audit Summary",
    "",
    `- **Base URL:** \`${meta.baseUrl}\``,
    `- **Combinations (Device x Locale x Theme):** ${meta.totalCombos}`,
    `- **Total Route/Scenario Checks:** ${meta.totalChecks}`,
    `- **Duration:** ${meta.durationSec.toFixed(1)}s`,
    `- **Unique Grouped Findings:** ${p0Groups.length} P0 | ${p1Groups.length} P1 | ${p2Groups.length} P2`,
    ...(meta.health
      ? [
          `- **Health Telemetry:** \`rateLimitRetries=${meta.health.rateLimitRetries}\`, \`authRedirects=${meta.health.authRedirects}\`, \`navigationFailures=${meta.health.navigationFailures}\`, \`http5xxCount=${meta.health.http5xxCount}\`, \`scenariosActivated=${meta.health.scenariosActivated}/${meta.health.scenariosTotal}\``,
          ...(meta.health.skippedRoutes.length > 0
            ? [`- **Skipped Routes:** ${meta.health.skippedRoutes.join("; ")}`]
            : []),
          ...(meta.health.skippedScenarios.length > 0
            ? [
                `- **Skipped Scenarios:** ${meta.health.skippedScenarios.join("; ")}`,
              ]
            : []),
        ]
      : []),
    "",
    "## Per-Device Summary",
    "",
    "| Device | Viewport | Checks | P0 Occ | P1 Occ | P2 Occ |",
    "| :--- | :--- | :---: | :---: | :---: | :---: |",
    ...deviceRows.map(
      (r) =>
        `| ${r.label} | \`${r.viewport}\` | ${r.checksRun} | ${r.p0Count} | ${r.p1Count} | ${r.p2Count} |`,
    ),
    "",
  ];

  const renderSection = (title: string, items: GroupedFinding[]) => {
    lines.push(`## ${title} (${items.length})`, "");
    if (items.length === 0) {
      lines.push("None found.", "");
      return;
    }
    for (const g of items) {
      const shot = g.screenshotPath
        ? ` | Shot: \`${path.basename(g.screenshotPath)}\``
        : "";
      lines.push(
        `- **[${g.severity}] \`${g.type}\`** — \`${g.path}\` (${g.scenario}, ${g.testCase}) — **${g.occurrenceCount} hits** across \`${g.affectedDevices.join(", ")}\`${shot}`,
        `  - ${g.sampleDetail}`,
      );
    }
    lines.push("");
  };

  renderSection("P0 Findings", p0Groups);
  renderSection("P1 Findings", p1Groups);
  renderSection("P2 Findings", p2Groups);

  const summaryPath = path.join(outDir, "audit-summary.md");
  fs.writeFileSync(summaryPath, lines.join("\n"), "utf8");
  return summaryPath;
}
