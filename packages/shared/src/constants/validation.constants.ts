export const PASSWORD_MIN_LENGTH = 6;
export const USER_NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;

export const ORG_NAME_MIN_LENGTH = 2;
export const ORG_NAME_MAX_LENGTH = 200;
export const ORG_SLUG_MIN_LENGTH = 2;
export const ORG_SLUG_MAX_LENGTH = 60;
export const ORG_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CANDIDATE_PHONE_MIN_DIGITS = 7;
export const CANDIDATE_PHONE_MAX_DIGITS = 15;
export const CANDIDATE_PHONE_MAX_INPUT_LENGTH = 30;
export const CANDIDATE_DISPLAY_NAME_MAX_LENGTH = 160;

export const NOTE_CONTENT_MAX_LENGTH = 5000;
export const REJECTION_REASON_MAX_LENGTH = 1000;

export const TRACKING_LINK_FIELD_MAX_LENGTH = 200;
export const TRACKING_REFERRER_MAX_LENGTH = 2000;

export const INTERVIEW_RATING_MIN = 1;
export const INTERVIEW_RATING_MAX = 5;
export const INTERVIEW_FEEDBACK_MAX_LENGTH = 4000;
export const INTERVIEW_NOTES_MAX_LENGTH = 4000;
export const INTERVIEW_LOCATION_MAX_LENGTH = 500;
export const INTERVIEW_ROUND_MIN = 1;
export const INTERVIEW_ROUND_MAX = 20;

export const JOB_OPENINGS_MIN = 1;
export const JOB_OPENINGS_MAX = 10000;
export const JOB_SALARY_CURRENCY_MAX_LENGTH = 10;
export const PIPELINE_STAGE_NAME_MAX_LENGTH = 100;
export const PIPELINE_STAGE_COLOR_MAX_LENGTH = 50;

export const EMAIL_FROM_NAME_MAX_LENGTH = 200;
export const EMAIL_SMTP_HOST_MAX_LENGTH = 255;
export const EMAIL_SMTP_USER_MAX_LENGTH = 255;
export const EMAIL_SMTP_PORT_MIN = 1;
export const EMAIL_SMTP_PORT_MAX = 65535;
export const EMAIL_SECRET_MAX_LENGTH = 1024;

export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const CANDIDATE_TAB_FILTERS = [
  "WITH_RESUME",
  "HAS_APPLICATIONS",
  "UNASSIGNED",
] as const;

export type CandidateTabFilter = (typeof CANDIDATE_TAB_FILTERS)[number];
