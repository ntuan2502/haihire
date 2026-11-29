import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  APP_ERROR_CODES,
  formatCandidateDisplayName,
  type CandidateDocument,
} from "@haihire/shared";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import {
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import {
  PrismaService,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import { fixUtf8String } from "../../common/doc-utils";
import { toTimestamp } from "../../common/date.util";
import { formatInterviewRecord } from "../../interviews/constants";

@Injectable()
export class CandidatesProfileService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(ActivitiesService)
    private readonly activitiesService?: ActivitiesService,
  ) {}

  async findOne(
    id: string,
    tenantOrgId?: string | null,
    currentUser?: { id?: string; name?: string } | null,
  ) {
    const where: { id: string; organizationId?: string } = { id };
    if (tenantOrgId) {
      where.organizationId = tenantOrgId;
    }

    const candidate = await this.prisma.candidate.findFirst({
      where,
      select: {
        id: true,
        organizationId: true,
        firstName: true,
        lastName: true,
        displayName: true,
        gender: true,
        dateOfBirth: true,
        email: true,
        phone: true,
        resumeUrl: true,
        resumeFileName: true,
        resumeFileSize: true,
        resumeMimeType: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
      },
    });

    if (!candidate || candidate.deletedAt) {
      if (tenantOrgId) {
        const otherOrg = await runWithSystemRlsBypass(this.prisma, (tx) =>
          tx.candidate.findFirst({
            where: { id },
            select: { id: true, organizationId: true, deletedAt: true },
          }),
        );
        if (
          otherOrg &&
          !otherOrg.deletedAt &&
          otherOrg.organizationId !== tenantOrgId
        ) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.CANDIDATE_ORG_MISMATCH,
            "Access denied: candidate belongs to another organization.",
            { id },
          );
        }
      }
      throw new AppNotFoundException(
        APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
        `Candidate with ID ${id} not found`,
        { id },
      );
    }

    // Fetch all applications for this candidate (excluding soft-deleted jobs)
    const rawApplications = await this.prisma.application.findMany({
      where: {
        candidateId: id,
        ...(tenantOrgId ? { organizationId: tenantOrgId } : {}),
        deletedAt: null,
        job: { deletedAt: null },
      },
      select: {
        id: true,
        candidateId: true,
        jobId: true,
        stage: true,
        resumeUrl: true,
        resumeFileName: true,
        resumeFileSize: true,
        resumeMimeType: true,
        orderIndex: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Fetch active jobs for each application
    const jobIds = [...new Set(rawApplications.map((a) => a.jobId))];
    const jobs =
      jobIds.length > 0
        ? await this.prisma.job.findMany({
            where: {
              id: { in: jobIds },
              organizationId: candidate.organizationId,
              deletedAt: null,
            },
            select: {
              id: true,
              title: true,
              department: true,
              location: true,
            },
          })
        : [];
    const jobMap = new Map(jobs.map((j) => [j.id, j]));
    const applications = rawApplications.filter((a) => jobMap.has(a.jobId));

    // Fetch interviews for each application
    const appIds = [...new Set(applications.map((a) => a.id))];
    const candidateInterviews =
      appIds.length > 0
        ? await this.prisma.interview.findMany({
            where: { applicationId: { in: appIds }, deletedAt: null },
          })
        : [];
    const interviewsByApp = new Map<string, Array<Record<string, unknown>>>();
    for (const intv of candidateInterviews) {
      const list = interviewsByApp.get(intv.applicationId) || [];
      list.push(formatInterviewRecord(intv));
      interviewsByApp.set(intv.applicationId, list);
    }

    const nameOrder = await resolveOrgNameDisplayOrder(
      this.prisma,
      candidate.organizationId,
    );
    const resolvedCandidateName = formatCandidateDisplayName(
      candidate,
      nameOrder,
    );

    const populatedApps = applications.map((app) => ({
      ...app,
      job: jobMap.get(app.jobId) || null,
      candidate: {
        id: candidate.id,
        name: resolvedCandidateName,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        displayName: candidate.displayName ?? null,
        email: candidate.email,
        phone: candidate.phone,
      },
      candidateName: resolvedCandidateName,
      candidateEmail: candidate.email,
      candidatePhone: candidate.phone,
      interviews: interviewsByApp.get(app.id) || [],
    }));

    // Aggregate all documents: candidate's documents + all documents from applications
    let dbDocs: CandidateDocument[] = [];
    try {
      const queried = await this.prisma.candidateDocument.findMany({
        where: {
          candidateId: id,
          organizationId: candidate.organizationId,
        },
        select: {
          id: true,
          name: true,
          url: true,
          size: true,
          mimeType: true,
          type: true,
          createdAt: true,
        },
      });
      if (Array.isArray(queried) && queried.length > 0) {
        dbDocs = queried.map((d) => ({
          ...d,
          createdAt: d.createdAt
            ? new Date(toTimestamp(d.createdAt)).toISOString()
            : new Date().toISOString(),
        }));
      }
    } catch {
      dbDocs = [];
    }

    const candidateDirectDocs: CandidateDocument[] = [...dbDocs];
    if (
      candidate.resumeUrl &&
      !candidateDirectDocs.some((d) => d.url === candidate.resumeUrl)
    ) {
      candidateDirectDocs.push({
        id: `doc-${candidate.id}`,
        name: fixUtf8String(candidate.resumeFileName || "Resume.pdf"),
        url: candidate.resumeUrl,
        size: candidate.resumeFileSize ?? null,
        mimeType: candidate.resumeMimeType ?? "application/pdf",
        type: "Resume",
        createdAt: candidate.createdAt
          ? new Date(toTimestamp(candidate.createdAt)).toISOString()
          : new Date().toISOString(),
      });
    }

    const allDocuments: CandidateDocument[] = [...candidateDirectDocs];
    const seenUrls = new Set(allDocuments.map((d) => d.url).filter(Boolean));

    for (const app of populatedApps) {
      if (app.resumeUrl && !seenUrls.has(app.resumeUrl)) {
        seenUrls.add(app.resumeUrl);
        allDocuments.push({
          id: `doc-${app.id}`,
          name: fixUtf8String(app.resumeFileName || "Application_Resume.pdf"),
          url: app.resumeUrl,
          size: app.resumeFileSize ?? null,
          mimeType: app.resumeMimeType ?? "application/pdf",
          type: "Resume",
          createdAt: app.createdAt
            ? new Date(toTimestamp(app.createdAt)).toISOString()
            : new Date().toISOString(),
          sourceApplicationId: app.id,
          jobTitle: app.job?.title || "Job Application",
        });
      }
    }

    if (currentUser?.id && this.activitiesService && candidate.organizationId) {
      this.activitiesService
        .createActivity({
          organizationId: candidate.organizationId,
          candidateId: candidate.id,
          type: "NOTE_ADDED",
          title: "Candidate Profile Accessed",
          description: `Candidate profile was accessed by ${currentUser.name || "recruiter"}`,
          actorId: currentUser.id,
          actorName: currentUser.name || "Recruiter",
          metadata: {
            action: "VIEW_PROFILE",
            accessType: "PII_READ",
            subType: "PII_READ",
            userName: currentUser.name || "Recruiter",
          },
        })
        .catch(() => {});
    }

    return {
      ...candidate,
      name: resolvedCandidateName,
      applications: populatedApps,
      applicationsCount: populatedApps.length,
      allDocuments,
    };
  }
}
