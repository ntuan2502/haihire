export enum SourcingChannel {
  LINKEDIN = "LINKEDIN",
  INDEED = "INDEED",
  GOOGLE_JOBS = "GOOGLE_JOBS",
  CAREER_SITE = "CAREER_SITE",
  REFERRAL = "REFERRAL",
  DIRECT = "DIRECT",
  HANDSHAKE = "HANDSHAKE",
  EMAIL = "EMAIL",
  WE_WORK_REMOTELY = "WE_WORK_REMOTELY",
  STACK_OVERFLOW = "STACK_OVERFLOW",
  TWITTER_X = "TWITTER_X",
  REDDIT = "REDDIT",
  GLASSDOOR = "GLASSDOOR",
  AGENCY = "AGENCY",
  FACEBOOK = "FACEBOOK",
  OTHER = "OTHER",
}

export const SOURCING_TIME_RANGES = ["7d", "30d", "90d", "all"] as const;

export type TimeRangeFilter = (typeof SOURCING_TIME_RANGES)[number];

export interface TrackingLinkItem {
  id: string;
  organizationId: string;
  name: string;
  token: string;
  source: SourcingChannel;
  customSource?: string | null;
  jobId?: string | null;
  jobTitle?: string | null;
  campaign?: string | null;
  medium?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
  clicksCount: number;
  applicationsCount: number;
  conversionRate: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelBreakdownItem {
  channel: SourcingChannel;
  count: number;
  percentage: number;
}

export interface TopTrackingLinkItem {
  id: string;
  name: string;
  token: string;
  source: SourcingChannel;
  jobTitle?: string | null;
  clicks: number;
  apps: number;
  cvr: number;
}

export interface TopReferrerItem {
  domain: string;
  count: number;
}

export interface RecentAttributedCandidateItem {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  candidateEmail: string;
  jobTitle: string;
  source: SourcingChannel;
  sourceDetails?: string | null;
  campaign?: string | null;
  stage: string;
  appliedAt: string;
}

export interface ConversionBySourceItem {
  source: SourcingChannel;
  new: number;
  screening: number;
  interview: number;
  offer: number;
  hired: number;
  rejected: number;
  hireRate: number;
}

export interface SourcingStats {
  trackedCount: number;
  totalApplications: number;
  attributionRate: number;
  activeLinksCount: number;
  totalLinksCount: number;
  untrackedCount: number;
  channelBreakdown: ChannelBreakdownItem[];
  topLinks: TopTrackingLinkItem[];
  topReferrers: TopReferrerItem[];
  recentAttributed: RecentAttributedCandidateItem[];
  conversionBySource: ConversionBySourceItem[];
}

export interface AttributionLogItem {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  candidateEmail: string;
  jobId: string;
  jobTitle: string;
  source: SourcingChannel;
  sourceDetails?: string | null;
  campaign?: string | null;
  stage: string;
  appliedAt: string;
}

export interface CreateTrackingLinkDto {
  name: string;
  source: SourcingChannel;
  customSource?: string;
  jobId?: string;
  campaign?: string;
  medium?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

export interface UpdateTrackingLinkDto {
  name?: string;
  source?: SourcingChannel;
  customSource?: string | null;
  jobId?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
  isActive?: boolean;
}

export interface PipelineStageBreakdown {
  stage: string;
  count: number;
  percentage: number;
}

export interface TimeSeriesPoint {
  date: string;
  count: number;
}

export interface AttributedApplicationDetailItem {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  candidateEmail: string;
  jobId: string;
  jobTitle: string;
  jobType?: string | null;
  referrer?: string | null;
  campaign?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
  stage: string;
  appliedAt: string;
}

export interface TrackingLinkDetail {
  link: TrackingLinkItem;
  stats: {
    clicks: number;
    applications: number;
    cvr: number;
    hireRate: number;
    allTimeAttributed: number;
  };
  pipeline: {
    total: number;
    stages: PipelineStageBreakdown[];
  };
  applicationsOverTime: TimeSeriesPoint[];
  attributedApplications: AttributedApplicationDetailItem[];
  referrerDomains: TopReferrerItem[];
}

export function buildPublicTrackingUrl(
  origin: string,
  orgSlug: string,
  token: string,
  jobId?: string | null,
  utms?: {
    utmSource?: string | null;
    utmMedium?: string | null;
    utmCampaign?: string | null;
    utmTerm?: string | null;
    utmContent?: string | null;
  },
): string {
  const jobSegment = jobId && jobId !== "ALL" ? `/${jobId}` : "";
  const params = new URLSearchParams();
  params.set("ref", token);
  if (utms?.utmSource) params.set("utm_source", utms.utmSource);
  if (utms?.utmMedium) params.set("utm_medium", utms.utmMedium);
  if (utms?.utmCampaign) params.set("utm_campaign", utms.utmCampaign);
  if (utms?.utmTerm) params.set("utm_term", utms.utmTerm);
  if (utms?.utmContent) params.set("utm_content", utms.utmContent);
  return `${origin}/careers/${orgSlug}${jobSegment}?${params.toString()}`;
}

const KNOWN_SOURCING_DOMAINS: Array<{
  domain: string;
  channel: SourcingChannel;
}> = [
  { domain: "linkedin.com", channel: SourcingChannel.LINKEDIN },
  { domain: "indeed.com", channel: SourcingChannel.INDEED },
  { domain: "google.com", channel: SourcingChannel.GOOGLE_JOBS },
  { domain: "glassdoor.com", channel: SourcingChannel.GLASSDOOR },
  { domain: "facebook.com", channel: SourcingChannel.FACEBOOK },
  { domain: "twitter.com", channel: SourcingChannel.TWITTER_X },
  { domain: "x.com", channel: SourcingChannel.TWITTER_X },
  { domain: "reddit.com", channel: SourcingChannel.REDDIT },
  { domain: "stackoverflow.com", channel: SourcingChannel.STACK_OVERFLOW },
  { domain: "handshake.com", channel: SourcingChannel.HANDSHAKE },
  { domain: "joinhandshake.com", channel: SourcingChannel.HANDSHAKE },
];

function extractHostname(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "";
  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
      .split(/[/?#]/)[0]
      .split(":")[0]
      .toLowerCase();
  }
}

export function resolveChannelFromDomain(
  domain?: string | null,
): SourcingChannel {
  if (!domain) return SourcingChannel.DIRECT;
  const host = extractHostname(domain);
  if (!host) return SourcingChannel.DIRECT;
  const match = KNOWN_SOURCING_DOMAINS.find(
    (entry) => host === entry.domain || host.endsWith(`.${entry.domain}`),
  );
  return match ? match.channel : SourcingChannel.OTHER;
}
