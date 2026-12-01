import { describe, expect, it } from "vitest";
import {
  auditPrometheusRulesContent,
  runPrometheusRulesAudit,
  validateExprSyntax,
} from "../check-prometheus-rules.ts";

describe("check-prometheus-rules CI gate", () => {
  it("validates balanced PromQL brackets while ignoring brackets inside quotes", () => {
    expect(
      validateExprSyntax('sum(rate(http_requests_total{status=~"5.."}[5m]))'),
    ).toEqual({
      valid: true,
    });
    expect(validateExprSyntax('up{job="foo[bar"} == 1')).toEqual({
      valid: true,
    });
    expect(validateExprSyntax("deriv(bullmq_dlq_size[15m]) > 0")).toEqual({
      valid: true,
    });

    const unclosed = validateExprSyntax("sum(rate(http_requests_total[5m])");
    expect(unclosed.valid).toBe(false);
    expect(unclosed.reason).toContain("Unclosed bracket");

    const unmatched = validateExprSyntax("sum(rate(foo[5m])))");
    expect(unmatched.valid).toBe(false);
    expect(unmatched.reason).toContain("Unmatched closing bracket");
  });

  it("rejects duplicate alerts, invalid severity, missing sre team label, and invalid duration", () => {
    const badYaml = `
groups:
  - name: bad
    rules:
      - alert: SampleAlert
        expr: "up == 0"
        for: 5minutes
        labels:
          severity: urgent
          team: platform
        annotations:
          summary: ""
          description: ""
      - alert: SampleAlert
        expr: "up == 0"
        for: 1m
        labels:
          severity: critical
          team: sre
        annotations:
          summary: "Down"
          description: "Check service"
`;
    const result = auditPrometheusRulesContent(badYaml);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes("Duplicate alert"))).toBe(true);
    expect(
      result.errors.some((e) => e.includes("invalid 'for' duration")),
    ).toBe(true);
    expect(
      result.errors.some((e) => e.includes("invalid 'labels.severity'")),
    ).toBe(true);
    expect(
      result.errors.some((e) => e.includes("required 'labels.team: sre'")),
    ).toBe(true);
    expect(
      result.errors.some((e) => e.includes("missing 'annotations.summary'")),
    ).toBe(true);
  });

  it("passes on live monitoring/prometheus/alert-rules.yml with all 20 alert rules", () => {
    const result = runPrometheusRulesAudit();
    expect(result.passed).toBe(true);
    expect(result.totalRules).toBe(20);
    expect(result.errors).toEqual([]);
  });

  it("returns indexed diagnostics without throwing on malformed null group or rule entries", () => {
    const nullGroupYaml = `
groups:
  - null
`;
    const nullGroupRes = auditPrometheusRulesContent(nullGroupYaml);
    expect(nullGroupRes.passed).toBe(false);
    expect(nullGroupRes.errors).toContain(
      "Group #1 is malformed (expected mapping object).",
    );

    const nullRuleYaml = `
groups:
  - name: mixed
    rules:
      - null
`;
    const nullRuleRes = auditPrometheusRulesContent(nullRuleYaml);
    expect(nullRuleRes.passed).toBe(false);
    expect(nullRuleRes.errors).toContain(
      'Rule #1 in group "mixed" is malformed (expected mapping object).',
    );
  });
});
