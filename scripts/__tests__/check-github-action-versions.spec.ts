import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import { checkGithubActionVersions } from "../check-github-action-versions";

describe("CI Gate: lint:github-action-versions (scripts/check-github-action-versions.ts)", () => {
  it("Test 1: passes when workflow uses dorny/paths-filter@v4", () => {
    const virtualFiles = {
      "ci-dev.yml": `
name: CI Dev
jobs:
  filter:
    steps:
      - uses: actions/checkout@v5
      - uses: dorny/paths-filter@v4
        id: filter
`,
    };

    const result = checkGithubActionVersions({ files: virtualFiles });
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it("Test 2: fails when workflow uses dorny/paths-filter@v3 with deprecation message", () => {
    const virtualFiles = {
      "ci-feature.yml": `
name: CI Feature
jobs:
  filter:
    steps:
      - uses: dorny/paths-filter@v3
`,
    };

    const result = checkGithubActionVersions({ files: virtualFiles });
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].message).toBe(
      "dorny/paths-filter@v3 is deprecated (Node 20). Use dorny/paths-filter@v4 or newer.",
    );
    expect(result.violations[0].file).toBe("ci-feature.yml");
    expect(result.violations[0].line).toBe(6);
  });

  it("Test 3: fails when workflow uses actions/checkout@v4", () => {
    const virtualFiles = {
      "ci-staging.yml": `
name: CI Staging
jobs:
  build:
    steps:
      - uses: actions/checkout@v4
`,
    };

    const result = checkGithubActionVersions({ files: virtualFiles });
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].action).toBe("actions/checkout");
    expect(result.violations[0].currentVersion).toBe("v4");
    expect(result.violations[0].message).toBe(
      "actions/checkout@v4 is deprecated (Node 20). Use actions/checkout@v5 or newer.",
    );
  });

  it("Test 4: passes when workflow contains only actions not in the minimum version table", () => {
    const virtualFiles = {
      "custom-deploy.yml": `
name: Deploy
jobs:
  deploy:
    steps:
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - uses: custom-org/my-action@v1
`,
    };

    const result = checkGithubActionVersions({ files: virtualFiles });
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it("Test 4b: enforces minimum versions for docker/* and softprops/action-gh-release and handles SHA pins safely", () => {
    const outdatedDockerAndSha = {
      "cd-release.yml": `
name: Release
jobs:
  publish:
    steps:
      - uses: docker/login-action@v3
      - uses: docker/setup-buildx-action@v3
      - uses: docker/metadata-action@v5
      - uses: docker/build-push-action@v6
      - uses: softprops/action-gh-release@v2
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4
`,
    };
    const failRes = checkGithubActionVersions({ files: outdatedDockerAndSha });
    expect(failRes.passed).toBe(false);
    expect(failRes.violations.map((v) => v.action)).toEqual([
      "docker/login-action",
      "docker/setup-buildx-action",
      "docker/metadata-action",
      "docker/build-push-action",
      "softprops/action-gh-release",
      "actions/checkout",
    ]);

    const compliantSha = {
      "cd-release.yml": `
name: Release
jobs:
  publish:
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v5
      - uses: docker/login-action@v4
      - uses: docker/setup-buildx-action@v4
      - uses: docker/metadata-action@v6
      - uses: docker/build-push-action@v7
      - uses: softprops/action-gh-release@v3
`,
    };
    const passRes = checkGithubActionVersions({ files: compliantSha });
    expect(passRes.passed).toBe(true);
    expect(passRes.violations).toHaveLength(0);
  });

  it("Test 5: fails when workflow uses unpinned aquasecurity/trivy-action and passes with v0.36.0", () => {
    const virtualFilesFail = {
      "cd-release.yml": `
name: CD Release
jobs:
  scan:
    steps:
      - uses: aquasecurity/trivy-action@master
`,
    };

    const resultFail = checkGithubActionVersions({ files: virtualFilesFail });
    expect(resultFail.passed).toBe(false);
    expect(resultFail.violations).toHaveLength(1);
    expect(resultFail.violations[0].action).toBe("aquasecurity/trivy-action");
    expect(resultFail.violations[0].minimumVersion).toBe("v0.36.0");

    const virtualFilesPass = {
      "cd-release.yml": `
name: CD Release
jobs:
  scan:
    steps:
      - uses: aquasecurity/trivy-action@v0.36.0
`,
    };

    const resultPass = checkGithubActionVersions({ files: virtualFilesPass });
    expect(resultPass.passed).toBe(true);
    expect(resultPass.violations).toHaveLength(0);
  });

  it("Test 6: fails when workflow uses github/codeql-action/upload-sarif@v3 and passes with v4", () => {
    const virtualFilesFail = {
      "cd-release.yml": `
name: CD Release
jobs:
  sarif:
    steps:
      - uses: github/codeql-action/upload-sarif@v3
`,
    };

    const resultFail = checkGithubActionVersions({ files: virtualFilesFail });
    expect(resultFail.passed).toBe(false);
    expect(resultFail.violations).toHaveLength(1);
    expect(resultFail.violations[0].action).toBe(
      "github/codeql-action/upload-sarif",
    );
    expect(resultFail.violations[0].minimumVersion).toBe("v4");

    const virtualFilesPass = {
      "cd-release.yml": `
name: CD Release
jobs:
  sarif:
    steps:
      - uses: github/codeql-action/upload-sarif@v4
`,
    };

    const resultPass = checkGithubActionVersions({ files: virtualFilesPass });
    expect(resultPass.passed).toBe(true);
    expect(resultPass.violations).toHaveLength(0);
  });

  it("Test 7: scans composite action files under actionsDir", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "haihire-actions-test-"),
    );

    try {
      const actionDir = path.join(tmpDir, "setup-demo");
      fs.mkdirSync(actionDir, { recursive: true });
      const actionFile = path.join(actionDir, "action.yml");

      fs.writeFileSync(
        actionFile,
        `name: Setup Demo
runs:
  using: composite
  steps:
    - uses: actions/setup-node@v4
`,
        "utf-8",
      );

      const resultFail = checkGithubActionVersions({
        workflowsDir: path.join(tmpDir, "missing-workflows"),
        actionsDir: tmpDir,
      });
      expect(resultFail.passed).toBe(false);
      expect(resultFail.violations).toHaveLength(1);
      expect(resultFail.violations[0].file).toBe(
        "actions/setup-demo/action.yml",
      );
      expect(resultFail.violations[0].action).toBe("actions/setup-node");

      fs.writeFileSync(
        actionFile,
        `name: Setup Demo
runs:
  using: composite
  steps:
    - uses: actions/setup-node@v5
`,
        "utf-8",
      );

      const resultPass = checkGithubActionVersions({
        workflowsDir: path.join(tmpDir, "missing-workflows"),
        actionsDir: tmpDir,
      });
      expect(resultPass.passed).toBe(true);
      expect(resultPass.violations).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("Test 8: handles single/double-quoted YAML scalars and explicit SHA version annotations", () => {
    const quotedAndAnnotated = {
      "quoted.yml": `
name: Quoted Checks
jobs:
  build:
    steps:
      - uses: "docker/login-action@v3"
      - uses: 'docker/setup-buildx-action@v3'
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # reviewed in PR 2
      - uses: docker/login-action@65b78e6e13532edd9afa3aa52ac7964289d1a9c8 # issue 12; v3.0.0
`,
    };
    const res = checkGithubActionVersions({ files: quotedAndAnnotated });
    expect(res.passed).toBe(false);
    expect(res.violations).toHaveLength(3);
    expect(res.violations.map((v) => v.action)).toEqual([
      "docker/login-action",
      "docker/setup-buildx-action",
      "docker/login-action",
    ]);
    expect(res.violations[2]?.currentVersion).toContain("v3.0.0");
  });
});
