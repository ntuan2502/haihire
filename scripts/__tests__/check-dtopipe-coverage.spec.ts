import { describe, expect, it } from "vitest";
import {
  auditControllerDtoPipeSource,
  checkDtoPipeCoverage,
} from "../check-dtopipe-coverage.ts";

describe("check-dtopipe-coverage AST gate", () => {
  it("flags unpiped @Body(), @Query(), and named @Query('param') without DtoPipe", () => {
    const source = `
      @Controller("sample")
      export class SampleController {
        @Get()
        list(
          @Query("organizationId") organizationId?: string,
          @Query("page", ParseIntPipe) page?: number,
          @Query() raw?: Record<string, string>,
        ) {}

        @Post()
        create(@Body() dto: CreateDto) {}
      }
    `;
    const res = auditControllerDtoPipeSource(
      source,
      "apps/api/src/sample/sample.controller.ts",
    );
    expect(res.violations).toHaveLength(4);
    expect(res.violations.map((v) => v.decorator)).toEqual([
      "Query",
      "Query",
      "Query",
      "Body",
    ]);
  });

  it("accepts whole-object @Query(DtoPipe(...)), named @Query('k', DtoPipe(...)), and multiline @Body(DtoPipe(...))", () => {
    const source = `
      @Controller("sample")
      export class SampleController {
        @Get()
        list(
          @Query(DtoPipe(ListQuerySchema)) query: ListQuerySchema,
          @Query(
            "organizationId",
            DtoPipe(optionalUuidQuery),
          ) organizationId?: string,
        ) {}

        @Post()
        create(
          @Body(DtoPipe(CreateDto)) dto: CreateDto,
        ) {}
      }
    `;
    const res = auditControllerDtoPipeSource(
      source,
      "apps/api/src/sample/sample.controller.ts",
    );
    expect(res.violations).toHaveLength(0);
    expect(res.bodyPiped).toBe(1);
    expect(res.queryPiped).toBe(2);
  });

  it("ignores @Query/@Body occurrences inside comments or strings", () => {
    const source = `
      // @Query("commented") @Body()
      const note = "@Query()";
      @Controller("clean")
      export class CleanController {
        @Get("ping")
        ping() { return { ok: true }; }
      }
    `;
    const res = auditControllerDtoPipeSource(
      source,
      "apps/api/src/clean/clean.controller.ts",
    );
    expect(res.violations).toHaveLength(0);
  });

  it("passes 100% across all real backend controllers", () => {
    const result = checkDtoPipeCoverage();
    expect(result.compliant).toBe(true);
    expect(result.totalControllers).toBeGreaterThanOrEqual(15);
    expect(result.violations).toEqual([]);
  });

  it("resolves aliased and namespace @nestjs/common Body/Query imports", () => {
    const aliasedSource = `
      import { Controller, Get, Post, Query as RequestQuery } from "@nestjs/common";
      import * as NestCommon from "@nestjs/common";

      @Controller("aliased")
      export class AliasedController {
        @Get("bad-alias")
        list(@RequestQuery() q: unknown) {}

        @Get("good-alias")
        listSafe(@RequestQuery(DtoPipe(QueryDto)) q: QueryDto) {}

        @Post("bad-ns")
        create(@NestCommon.Body() body: unknown) {}

        @Post("good-ns")
        createSafe(@NestCommon.Body(DtoPipe(BodyDto)) body: BodyDto) {}
      }
    `;
    const res = auditControllerDtoPipeSource(
      aliasedSource,
      "apps/api/src/aliased/aliased.controller.ts",
    );
    expect(res.violations).toHaveLength(2);
    expect(res.violations.map((v) => v.decorator)).toEqual(["Query", "Body"]);
    expect(res.queryPiped).toBe(1);
    expect(res.bodyPiped).toBe(1);
  });
});
