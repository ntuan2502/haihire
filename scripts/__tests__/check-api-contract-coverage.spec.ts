import { describe, expect, it } from "vitest";
import {
  auditApiContract,
  EXPECTED_DOMAIN_CONTROLLERS,
  parseControllerEndpoints,
} from "../check-api-contract-coverage.ts";

describe("check-api-contract-coverage AST gate", () => {
  it("counts multiline @Body(...) decorators even when preceded by @Request() or @Param() and detects @Sse()", () => {
    const source = `
      @Controller("jobs")
      export class JobsController {
        @Post(":id/stages")
        updateStages(
          @Request() req: { user: { id: string } },
          @Param("id", new ParseUUIDPipe()) id: string,
          @Body(DtoPipe(UpsertStagesDto)) dto: UpsertStagesDto,
        ) {}

        @Sse("stream")
        stream() {}

        @Get("list")
        list() {}
      }
    `;
    const endpoints = parseControllerEndpoints(source, "jobs.controller.ts");
    expect(endpoints).toHaveLength(3);
    expect(endpoints[0]).toMatchObject({
      httpMethod: "POST",
      fullRoute: "/jobs/:id/stages",
      hasBody: true,
      methodName: "updateStages",
    });
    expect(endpoints[1]).toMatchObject({
      httpMethod: "SSE",
      fullRoute: "/jobs/stream",
      hasBody: false,
    });
    expect(endpoints[2]).toMatchObject({
      httpMethod: "GET",
      fullRoute: "/jobs/list",
      hasBody: false,
    });
  });

  it("includes trash.controller.ts among expected domain controllers and passes full workspace audit", () => {
    expect(EXPECTED_DOMAIN_CONTROLLERS).toContain("trash.controller.ts");
    expect(EXPECTED_DOMAIN_CONTROLLERS).toHaveLength(13);

    const result = auditApiContract();
    expect(result.compliant).toBe(true);
    expect(result.controllersCount).toBe(15);
    expect(result.bodyEndpointsCount).toBeGreaterThanOrEqual(50);
    expect(result.endpoints.some((e) => e.httpMethod === "SSE")).toBe(true);
    expect(result.missingControllers).toEqual([]);
  });

  it("expands literal path arrays into separate endpoints, rejects unsupported expressions, and fails on missing backend dir", () => {
    const unsupported: string[] = [];
    const multi = parseControllerEndpoints(
      `@Controller("jobs")
       export class JobsController {
         @Get(["old", "new"])
         legacyList() {}
         @Get(DYNAMIC_ROUTE)
         dyn() {}
       }`,
      "jobs.controller.ts",
      unsupported,
    );
    expect(multi.map((e) => e.fullRoute)).toEqual(["/jobs/old", "/jobs/new"]);
    expect(unsupported).toHaveLength(1);

    const missingBackend = auditApiContract({
      backendDir: "Z:/non-existent-backend-dir",
    });
    expect(missingBackend.compliant).toBe(false);
    expect(missingBackend.backendMissing).toBe(true);
  });
});
