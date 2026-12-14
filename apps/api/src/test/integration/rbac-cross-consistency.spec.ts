import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import {
  ApplicationStage,
  InterviewFormat,
  InterviewType,
  Role,
} from "@prisma/client";
import { PERMISSION_LIST, type Permission } from "@haihire/shared";
import { createTestApp, type TestAppContext } from "../helpers/test-app";
import { cleanDatabase } from "../helpers/test-db";
import {
  createTestApplication,
  createTestCandidate,
  createTestJob,
  createTestMember,
  createTestOrg,
  createTestUser,
  generateTestAuthCookie,
} from "../helpers/test-fixtures";

describe("Vitest Integration: RBAC Cross-Endpoint Invariant Matrix", () => {
  let ctx: TestAppContext;
  let jwtService: JwtService;

  let ownerId: string;
  let memberAId: string;
  let memberBId: string;
  let orgId: string;
  let job1Id: string;
  let job2Id: string;
  let candAssignedId: string;
  let candOtherId: string;
  let candUnassignedId: string;
  let appAssignedId: string;
  let appOtherId: string;
  let appUnassignedId: string;
  let intAssignedId: string;
  let intOtherId: string;
  let ownerAgent: ReturnType<TestAppContext["createAgent"]>;
  let memberAgent: ReturnType<TestAppContext["createAgent"]>;

  beforeAll(async () => {
    ctx = await createTestApp();
    jwtService = ctx.app.get(JwtService);
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.close();
    }
  });

  async function setMemberPermissions(grantedSet: ReadonlySet<Permission>) {
    const permissions = PERMISSION_LIST.map((permission) => ({
      permission,
      granted: grantedSet.has(permission),
    }));
    const res = await ownerAgent.patch(
      `/organizations/my/roles/${Role.MEMBER}/permissions`,
      {
        permissions,
      },
    );
    expect(res.status).toBe(200);
  }

  beforeEach(async () => {
    await cleanDatabase(ctx.prisma);

    const owner = await createTestUser(ctx.prisma, {
      firstName: "Owner",
      lastName: "Admin",
    });
    const memberA = await createTestUser(ctx.prisma, {
      firstName: "Member",
      lastName: "Alpha",
    });
    const memberB = await createTestUser(ctx.prisma, {
      firstName: "Member",
      lastName: "Beta",
    });

    ownerId = owner.id;
    memberAId = memberA.id;
    memberBId = memberB.id;

    const org = await createTestOrg(ctx.prisma, ownerId);
    orgId = org.id;

    await createTestMember(ctx.prisma, orgId, memberAId, Role.MEMBER);
    await createTestMember(ctx.prisma, orgId, memberBId, Role.MEMBER);

    const job1 = await createTestJob(ctx.prisma, orgId, ownerId, {
      title: "Solutions Architect",
    });
    const job2 = await createTestJob(ctx.prisma, orgId, ownerId, {
      title: "Backend Engineer",
    });
    job1Id = job1.id;
    job2Id = job2.id;

    const candAssigned = await createTestCandidate(ctx.prisma, orgId, {
      firstName: "Ha",
      lastName: "Assigned",
      email: "assigned@example.com",
    });
    const candOther = await createTestCandidate(ctx.prisma, orgId, {
      firstName: "Binh",
      lastName: "Other",
      email: "other-interviewer@example.com",
    });
    const candUnassigned = await createTestCandidate(ctx.prisma, orgId, {
      firstName: "Chi",
      lastName: "Unassigned",
      email: "unassigned@example.com",
    });
    candAssignedId = candAssigned.id;
    candOtherId = candOther.id;
    candUnassignedId = candUnassigned.id;

    const appAssigned = await createTestApplication(
      ctx.prisma,
      orgId,
      job1Id,
      candAssignedId,
      { stage: ApplicationStage.INTERVIEW },
    );
    const appOther = await createTestApplication(
      ctx.prisma,
      orgId,
      job1Id,
      candOtherId,
      { stage: ApplicationStage.INTERVIEW },
    );
    const appUnassigned = await createTestApplication(
      ctx.prisma,
      orgId,
      job2Id,
      candUnassignedId,
      { stage: ApplicationStage.APPLIED },
    );
    appAssignedId = appAssigned.id;
    appOtherId = appOther.id;
    appUnassignedId = appUnassigned.id;

    const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const intAssigned = await ctx.prisma.interview.create({
      data: {
        id: randomUUID(),
        organizationId: orgId,
        applicationId: appAssignedId,
        interviewer: "Member Alpha",
        interviewerId: memberAId,
        scheduledAt,
        type: InterviewType.TECHNICAL,
        format: InterviewFormat.MEET,
        linkOrLocation: "https://meet.example.com/a",
        round: 1,
      },
    });
    const intOther = await ctx.prisma.interview.create({
      data: {
        id: randomUUID(),
        organizationId: orgId,
        applicationId: appOtherId,
        interviewer: "Member Beta",
        interviewerId: memberBId,
        scheduledAt,
        type: InterviewType.TECHNICAL,
        format: InterviewFormat.MEET,
        linkOrLocation: "https://meet.example.com/b",
        round: 1,
      },
    });
    intAssignedId = intAssigned.id;
    intOtherId = intOther.id;

    ownerAgent = ctx.createAgent();
    const ownerCookie = generateTestAuthCookie(jwtService, owner, orgId);
    ownerAgent.setCookie(
      "haihire_token",
      ownerCookie.replace("haihire_token=", ""),
    );

    memberAgent = ctx.createAgent();
    const memberCookie = generateTestAuthCookie(jwtService, memberA, orgId);
    memberAgent.setCookie(
      "haihire_token",
      memberCookie.replace("haihire_token=", ""),
    );
  });

  it("Profile 1 (Assigned-only): cross-endpoint counts match 1:1 and zero unassigned/other-interviewer records leak", async () => {
    await setMemberPermissions(
      new Set<Permission>([
        "org:view",
        "job:view",
        "candidate:view",
        "application:view_assigned",
        "interview:view_own",
      ]),
    );

    const [
      navRes,
      jobsRes,
      job1Res,
      job2Res,
      appsRes,
      statsRes,
      job1AppsRes,
      interviewsRes,
      candidatesRes,
      candAssignedRes,
      candOtherRes,
    ] = await Promise.all([
      memberAgent.get("/organizations/my/nav-counts"),
      memberAgent.get("/jobs"),
      memberAgent.get(`/jobs/${job1Id}`),
      memberAgent.get(`/jobs/${job2Id}`),
      memberAgent.get("/applications"),
      memberAgent.get("/applications/stats"),
      memberAgent.get(`/applications/job/${job1Id}`),
      memberAgent.get("/interviews"),
      memberAgent.get("/candidates"),
      memberAgent.get(`/candidates/${candAssignedId}`),
      memberAgent.get(`/candidates/${candOtherId}`),
    ]);

    for (const res of [
      navRes,
      jobsRes,
      job1Res,
      job2Res,
      appsRes,
      statsRes,
      job1AppsRes,
      interviewsRes,
      candidatesRes,
      candAssignedRes,
      candOtherRes,
    ]) {
      expect(res.status).toBe(200);
    }

    const nav = (await navRes.json()) as {
      jobs?: number;
      candidates?: number;
      applications?: number;
      interviews?: number;
    };
    const jobsBody = (await jobsRes.json()) as {
      data: Array<{
        id: string;
        applicationsCount: number;
        applicationsByStage: Record<string, number>;
      }>;
    };
    const job1Detail = (await job1Res.json()) as {
      applicationsCount: number;
      applications: Array<{ id: string }>;
    };
    const job2Detail = (await job2Res.json()) as {
      applicationsCount: number;
      applications: Array<{ id: string }>;
    };
    const appsBody = (await appsRes.json()) as {
      total: number;
      data: Array<{ id: string }>;
    };
    const statsBody = (await statsRes.json()) as { totalApplications: number };
    const job1Apps = (await job1AppsRes.json()) as Array<{ id: string }>;
    const interviewsBody = (await interviewsRes.json()) as {
      total: number;
      data: Array<{ id: string }>;
    };
    const candidatesBody = (await candidatesRes.json()) as {
      data: Array<{
        id: string;
        applicationsCount: number;
        applications: Array<{ id: string }>;
      }>;
    };
    const candAssignedDetail = (await candAssignedRes.json()) as {
      applicationsCount: number;
      applications: Array<{ id: string }>;
    };
    const candOtherDetail = (await candOtherRes.json()) as {
      applicationsCount: number;
      applications: Array<{ id: string }>;
    };

    const totalJobsAppsCount = jobsBody.data.reduce(
      (sum, j) => sum + j.applicationsCount,
      0,
    );
    expect(nav.applications).toBe(1);
    expect(appsBody.total).toBe(1);
    expect(statsBody.totalApplications).toBe(1);
    expect(totalJobsAppsCount).toBe(1);

    const listedJob1 = jobsBody.data.find((j) => j.id === job1Id);
    const listedJob2 = jobsBody.data.find((j) => j.id === job2Id);
    expect(listedJob1?.applicationsCount).toBe(1);
    expect(listedJob1?.applicationsByStage).toEqual({ INTERVIEW: 1 });
    expect(listedJob2?.applicationsCount).toBe(0);
    expect(listedJob2?.applicationsByStage).toEqual({});

    expect(job1Detail.applicationsCount).toBe(1);
    expect(job1Detail.applications.map((a) => a.id)).toEqual([appAssignedId]);
    expect(job2Detail.applicationsCount).toBe(0);
    expect(job2Detail.applications).toEqual([]);
    expect(job1Apps.map((a) => a.id)).toEqual([appAssignedId]);

    expect(nav.interviews).toBe(1);
    expect(interviewsBody.total).toBe(1);
    expect(interviewsBody.data.map((i) => i.id)).toEqual([intAssignedId]);

    expect(candAssignedDetail.applicationsCount).toBe(1);
    expect(candAssignedDetail.applications.map((a) => a.id)).toEqual([
      appAssignedId,
    ]);
    expect(candOtherDetail.applicationsCount).toBe(0);
    expect(candOtherDetail.applications).toEqual([]);

    const candAssignedRow = candidatesBody.data.find(
      (c) => c.id === candAssignedId,
    );
    const candOtherRow = candidatesBody.data.find((c) => c.id === candOtherId);
    expect(candAssignedRow?.applicationsCount).toBe(1);
    expect(candOtherRow?.applicationsCount).toBe(0);

    // Zero cross-interviewer or unassigned leakage in serialized payloads
    const serializedScopedPayloads = JSON.stringify({
      jobsBody,
      job1Detail,
      job2Detail,
      appsBody,
      job1Apps,
      interviewsBody,
      candidatesBody,
      candAssignedDetail,
      candOtherDetail,
    });
    expect(serializedScopedPayloads).not.toContain(appOtherId);
    expect(serializedScopedPayloads).not.toContain(appUnassignedId);
    expect(serializedScopedPayloads).not.toContain(intOtherId);
  });

  it("Profile 2 (Jobs-only): /jobs returns 200 with 0 counts and protected domains return 403", async () => {
    await setMemberPermissions(new Set<Permission>(["org:view", "job:view"]));

    const jobsRes = await memberAgent.get("/jobs");
    expect(jobsRes.status).toBe(200);
    const jobsBody = (await jobsRes.json()) as {
      data: Array<{ applicationsCount: number }>;
    };
    expect(jobsBody.data).toHaveLength(2);
    expect(jobsBody.data.every((j) => j.applicationsCount === 0)).toBe(true);

    const forbiddenEndpoints = [
      "/applications",
      "/applications/stats",
      `/applications/job/${job1Id}`,
      "/interviews",
      "/candidates",
      `/candidates/${candAssignedId}`,
      "/sourcing/stats",
    ];
    const responses = await Promise.all(
      forbiddenEndpoints.map((url) => memberAgent.get(url)),
    );
    for (const res of responses) {
      expect(res.status).toBe(403);
    }
  });

  it("Profile 3 (Full view): cross-endpoint totals match all 3 applications and 2 interviews", async () => {
    await setMemberPermissions(
      new Set<Permission>([
        "org:view",
        "job:view",
        "candidate:view",
        "application:view",
        "interview:view",
      ]),
    );

    const [navRes, jobsRes, appsRes, statsRes, interviewsRes] =
      await Promise.all([
        memberAgent.get("/organizations/my/nav-counts"),
        memberAgent.get("/jobs"),
        memberAgent.get("/applications"),
        memberAgent.get("/applications/stats"),
        memberAgent.get("/interviews"),
      ]);

    for (const res of [navRes, jobsRes, appsRes, statsRes, interviewsRes]) {
      expect(res.status).toBe(200);
    }

    const nav = (await navRes.json()) as {
      applications?: number;
      interviews?: number;
    };
    const jobsBody = (await jobsRes.json()) as {
      data: Array<{ applicationsCount: number }>;
    };
    const appsBody = (await appsRes.json()) as { total: number };
    const statsBody = (await statsRes.json()) as { totalApplications: number };
    const interviewsBody = (await interviewsRes.json()) as { total: number };

    const totalJobsAppsCount = jobsBody.data.reduce(
      (sum, j) => sum + j.applicationsCount,
      0,
    );
    expect(nav.applications).toBe(3);
    expect(appsBody.total).toBe(3);
    expect(statsBody.totalApplications).toBe(3);
    expect(totalJobsAppsCount).toBe(3);

    expect(nav.interviews).toBe(2);
    expect(interviewsBody.total).toBe(2);
  });

  it("Profile 4 (Single-view revocation sweep): revoking each view permission returns 403 on its endpoint", async () => {
    const viewChecks: Array<{
      permissions: Permission[];
      forbiddenUrl: string;
    }> = [
      { permissions: ["org:view"], forbiddenUrl: "/jobs" },
      { permissions: ["org:view"], forbiddenUrl: "/candidates" },
      { permissions: ["org:view"], forbiddenUrl: "/applications" },
      { permissions: ["org:view"], forbiddenUrl: "/interviews" },
      { permissions: ["org:view"], forbiddenUrl: "/sourcing/stats" },
      { permissions: ["org:view"], forbiddenUrl: "/email/templates" },
      { permissions: ["org:view"], forbiddenUrl: "/organizations/my/members" },
      {
        permissions: ["org:view"],
        forbiddenUrl: "/organizations/my/roles/permissions",
      },
      {
        permissions: ["org:view"],
        forbiddenUrl: "/organizations/my/audit-log",
      },
      { permissions: ["org:view"], forbiddenUrl: "/ai-settings" },
    ];

    // All routes share the same minimal permission set (org:view only), so one update covers the sweep
    await setMemberPermissions(new Set<Permission>(["org:view"]));
    const results = await Promise.all(
      viewChecks.map(async ({ forbiddenUrl }) => ({
        forbiddenUrl,
        status: (await memberAgent.get(forbiddenUrl)).status,
      })),
    );
    for (const item of results) {
      expect(item).toEqual({ forbiddenUrl: item.forbiddenUrl, status: 403 });
    }
  });

  it("Profile 5 (Assigned applications without interview read permissions): hides embedded interviews on GET /applications/:id and GET /jobs/:id", async () => {
    await setMemberPermissions(
      new Set<Permission>([
        "org:view",
        "job:view",
        "candidate:view",
        "application:view_assigned",
      ]),
    );

    const [appDetailRes, jobDetailRes, interviewsRes] = await Promise.all([
      memberAgent.get(`/applications/${appAssignedId}`),
      memberAgent.get(`/jobs/${job1Id}`),
      memberAgent.get("/interviews"),
    ]);

    expect(appDetailRes.status).toBe(200);
    expect(jobDetailRes.status).toBe(200);
    expect(interviewsRes.status).toBe(403);

    const appDetail = (await appDetailRes.json()) as {
      interviews: unknown[];
    };
    const jobDetail = (await jobDetailRes.json()) as {
      applications: Array<{ id: string; interviews?: unknown[] }>;
    };

    expect(appDetail.interviews).toEqual([]);
    const embeddedApp = jobDetail.applications.find(
      (a) => a.id === appAssignedId,
    );
    expect(embeddedApp).toBeDefined();
    expect(embeddedApp?.interviews ?? []).toEqual([]);
  });
});
