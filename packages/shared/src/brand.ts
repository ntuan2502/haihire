export const BRAND_CONFIG = {
  name: "HaiHire",
  legalName: "HaiHire Platform",
  shortName: "HaiHire",
  monogram: "H",
  tagline: "Modern Applicant Tracking System",
  description:
    "Next-Gen ATS with drag-and-drop hiring pipeline, MinIO CV storage, and live job board",
  domain: "haihire.tun.io.vn",
  careersTitle: "HaiHire Careers",
  systemEmailFromName: "HaiHire Platform",
  supportEmail: "support@haihire.tun.io.vn",
} as const;

export type BrandConfig = typeof BRAND_CONFIG;
