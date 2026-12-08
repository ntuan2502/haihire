import {
  buildCareerJobSlug,
  buildPublicTrackingUrl,
  SourcingChannel,
  type TrackingLinkItem,
} from "@haihire/shared";

type LinkUrlSource = Pick<
  TrackingLinkItem,
  | "token"
  | "jobId"
  | "jobTitle"
  | "utmSource"
  | "utmMedium"
  | "utmCampaign"
  | "utmTerm"
  | "utmContent"
>;

/**
 * Builds the canonical public career tracking URL using the shared job slug
 * (`{title-slug}-{shortId}`) so list and detail views always emit identical links.
 */
export function buildTrackingLinkUrl(
  origin: string,
  orgSlug: string,
  link: LinkUrlSource,
): string {
  const jobSlug = link.jobId
    ? buildCareerJobSlug({ id: link.jobId, title: link.jobTitle })
    : undefined;

  return buildPublicTrackingUrl(origin, orgSlug, link.token, jobSlug, {
    utmSource: link.utmSource,
    utmMedium: link.utmMedium,
    utmCampaign: link.utmCampaign,
    utmTerm: link.utmTerm,
    utmContent: link.utmContent,
  });
}

/**
 * Builds the relative public career path for in-app external links.
 */
export function buildTrackingLinkPath(
  orgSlug: string,
  link: LinkUrlSource,
): string {
  return buildTrackingLinkUrl("", orgSlug, link);
}

/**
 * Resolves a human-readable sourcing channel label, preferring non-empty custom labels.
 */
export function getChannelLabel(
  t: (key: never) => string,
  channel: SourcingChannel | string,
  customLabel?: string | null,
): string {
  const custom = customLabel?.trim();
  if (custom) return custom;

  const key = `sourcing.channels.${channel}`;
  const translated = (t as (k: string) => string)(key);
  if (translated && translated !== key) {
    return translated;
  }
  return String(channel);
}
