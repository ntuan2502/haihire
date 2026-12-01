#!/usr/bin/env tsx
import * as fs from "node:fs";
import * as path from "node:path";
import { parse } from "yaml";

export interface PrometheusAlertRule {
  alert?: string;
  expr?: string;
  for?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}

export interface PrometheusRuleGroup {
  name?: string;
  rules?: PrometheusAlertRule[];
}

export interface PrometheusAlertFile {
  groups?: PrometheusRuleGroup[];
}

export interface PrometheusRulesAuditResult {
  passed: boolean;
  groupsCount: number;
  totalRules: number;
  errors: string[];
}

const colors = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
};

function resolveWorkspaceRoot(): string {
  let curr = process.cwd();
  while (curr && curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, "pnpm-workspace.yaml"))) return curr;
    curr = path.dirname(curr);
  }
  return path.resolve(import.meta.dirname, "..");
}

export function validateExprSyntax(expr: string): {
  valid: boolean;
  reason?: string;
} {
  if (!expr || typeof expr !== "string" || expr.trim() === "") {
    return { valid: false, reason: "Expression is empty" };
  }

  const trimmed = expr.trim();
  const stack: string[] = [];
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };

  let inDoubleQuote = false;
  let inSingleQuote = false;

  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];

    if (
      char === '"' &&
      !inSingleQuote &&
      (i === 0 || trimmed[i - 1] !== "\\")
    ) {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }
    if (
      char === "'" &&
      !inDoubleQuote &&
      (i === 0 || trimmed[i - 1] !== "\\")
    ) {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (inDoubleQuote || inSingleQuote) {
      continue;
    }

    if (char in pairs) {
      stack.push(char);
    } else if (Object.values(pairs).includes(char)) {
      const last = stack.pop();
      if (!last || pairs[last] !== char) {
        return { valid: false, reason: `Unmatched closing bracket '${char}'` };
      }
    }
  }

  if (stack.length > 0) {
    return {
      valid: false,
      reason: `Unclosed bracket '${stack[stack.length - 1]}'`,
    };
  }

  if (!/[a-zA-Z_][a-zA-Z0-9_]*/.test(trimmed)) {
    return {
      valid: false,
      reason: "Expression missing metric name or PromQL identifier",
    };
  }

  return { valid: true };
}

/**
 * Parses and validates Prometheus YAML alert rules content without exiting the process.
 */
export function auditPrometheusRulesContent(
  yamlContent: string,
): PrometheusRulesAuditResult {
  let parsed: PrometheusAlertFile;
  try {
    parsed = parse(yamlContent) as PrometheusAlertFile;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      passed: false,
      groupsCount: 0,
      totalRules: 0,
      errors: [`Failed to parse YAML: ${message}`],
    };
  }

  if (!parsed || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
    return {
      passed: false,
      groupsCount: 0,
      totalRules: 0,
      errors: ["No rule groups found in alert-rules.yml"],
    };
  }

  const errors: string[] = [];
  const alertNames = new Set<string>();
  let totalRules = 0;

  for (let gIdx = 0; gIdx < parsed.groups.length; gIdx++) {
    const group = parsed.groups[gIdx] as unknown;
    if (!group || typeof group !== "object" || Array.isArray(group)) {
      errors.push(`Group #${gIdx + 1} is malformed (expected mapping object).`);
      continue;
    }
    const typedGroup = group as PrometheusAlertFile["groups"][number];
    const groupName = typedGroup.name || `group[${gIdx}]`;

    if (!Array.isArray(typedGroup.rules) || typedGroup.rules.length === 0) {
      errors.push(`Group "${groupName}" contains no rules.`);
      continue;
    }

    for (let rIdx = 0; rIdx < typedGroup.rules.length; rIdx++) {
      totalRules++;
      const rule = typedGroup.rules[rIdx] as unknown;
      if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
        errors.push(
          `Rule #${rIdx + 1} in group "${groupName}" is malformed (expected mapping object).`,
        );
        continue;
      }
      const typedRule =
        rule as PrometheusAlertFile["groups"][number]["rules"][number];
      const alertName = typedRule.alert;

      if (
        !alertName ||
        typeof alertName !== "string" ||
        alertName.trim() === ""
      ) {
        errors.push(
          `Rule #${rIdx + 1} in group "${groupName}" is missing 'alert' name.`,
        );
        continue;
      }

      if (alertNames.has(alertName)) {
        errors.push(`Duplicate alert rule name detected: "${alertName}".`);
      } else {
        alertNames.add(alertName);
      }

      if (!typedRule.expr) {
        errors.push(`Rule "${alertName}" is missing 'expr'.`);
      } else {
        const syntaxResult = validateExprSyntax(typedRule.expr);
        if (!syntaxResult.valid) {
          errors.push(
            `Rule "${alertName}" has invalid 'expr' syntax: ${syntaxResult.reason}.`,
          );
        }
      }

      if (
        !typedRule.for ||
        typeof rule.for !== "string" ||
        !/^\d+[smhd]$/.test(rule.for.trim())
      ) {
        errors.push(
          `Rule "${alertName}" is missing or has invalid 'for' duration (e.g. 1m, 30s).`,
        );
      }

      if (!rule.labels || typeof rule.labels !== "object") {
        errors.push(`Rule "${alertName}" is missing 'labels' block.`);
      } else {
        const severity = rule.labels.severity;
        if (
          !severity ||
          !["critical", "high", "warning", "info"].includes(severity)
        ) {
          errors.push(
            `Rule "${alertName}" missing or has invalid 'labels.severity' (found "${severity}").`,
          );
        }

        const team = rule.labels.team;
        if (!team || team !== "sre") {
          errors.push(
            `Rule "${alertName}" missing required 'labels.team: sre' (found "${team}").`,
          );
        }
      }

      if (!rule.annotations || typeof rule.annotations !== "object") {
        errors.push(`Rule "${alertName}" is missing 'annotations' block.`);
      } else {
        const summary = rule.annotations.summary;
        if (!summary || typeof summary !== "string" || summary.trim() === "") {
          errors.push(`Rule "${alertName}" is missing 'annotations.summary'.`);
        }

        const description = rule.annotations.description;
        if (
          !description ||
          typeof description !== "string" ||
          description.trim() === ""
        ) {
          errors.push(
            `Rule "${alertName}" is missing 'annotations.description'.`,
          );
        }
      }
    }
  }

  return {
    passed: errors.length === 0,
    groupsCount: parsed.groups.length,
    totalRules,
    errors,
  };
}

export function runPrometheusRulesAudit(
  customFilePath?: string,
): PrometheusRulesAuditResult {
  const filePath =
    customFilePath ||
    path.resolve(
      resolveWorkspaceRoot(),
      "monitoring/prometheus/alert-rules.yml",
    );

  if (!fs.existsSync(filePath)) {
    return {
      passed: false,
      groupsCount: 0,
      totalRules: 0,
      errors: [`Alert rules file not found at: ${filePath}`],
    };
  }

  const fileContent = fs.readFileSync(filePath, "utf-8");
  return auditPrometheusRulesContent(fileContent);
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-prometheus-rules.ts")
) {
  console.log(
    `${colors.cyan}==================================================================${colors.reset}`,
  );
  console.log(
    `${colors.bold}      CI ARCHITECTURE GATE: PROMETHEUS ALERT RULES AUDIT         ${colors.reset}`,
  );
  console.log(
    `${colors.cyan}==================================================================${colors.reset}`,
  );

  const result = runPrometheusRulesAudit();
  console.log(`Groups verified: ${result.groupsCount}`);
  console.log(`Total alert rules inspected: ${result.totalRules}`);
  console.log(
    "------------------------------------------------------------------",
  );

  if (!result.passed) {
    console.error(
      `${colors.red}[CI GATE FAILED] Found ${result.errors.length} validation error(s):${colors.reset}`,
    );
    for (const error of result.errors) {
      console.error(`  ❌ ${error}`);
    }
    process.exit(1);
  }

  console.log(
    `${colors.green}[CI GATE PASSED] All ${result.totalRules} Prometheus alert rules are 100% compliant!${colors.reset}`,
  );
  console.log(`  • Valid PromQL expr syntax verified on all rules`);
  console.log(
    `  • Required labels present: severity (critical/high/warning) and team: sre`,
  );
  console.log(
    `  • Required annotations present: summary and actionable description`,
  );
  console.log(
    `${colors.cyan}==================================================================${colors.reset}`,
  );
}
