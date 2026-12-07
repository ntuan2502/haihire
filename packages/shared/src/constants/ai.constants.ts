import { TEXT_LIMIT_SHORT } from "./validation.constants";

export const MAX_AI_CONNECTIONS_PER_ORG = 20;
export const MAX_BATCH_AI_SCORE_LIMIT = 20;
export const MAX_JOB_SCORING_CRITERIA = 12;

export const AI_CONNECTION_NAME_MAX_LENGTH = 80;
export const AI_MODEL_ID_MAX_LENGTH = 150;
export const AI_API_KEY_MAX_LENGTH = 500;
export const AI_BASE_URL_MAX_LENGTH = 500;
export const AI_ROUTE_WEIGHT_MIN = 1;
export const AI_ROUTE_WEIGHT_MAX = 100;
export const AI_FEATURE_ROUTES_MAX = 10;

export const AI_SCORING_CRITERION_KEY_MAX_LENGTH = 60;
export const AI_SCORING_CRITERION_TITLE_MAX_LENGTH = 160;
export const AI_SCORING_CRITERION_DESC_MAX_LENGTH = TEXT_LIMIT_SHORT;
export const AI_SCORING_CRITERION_WEIGHT_MIN = 0;
export const AI_SCORING_CRITERION_WEIGHT_MAX = 100;
export const AI_SCORING_CRITERION_MAX_SCORE_MIN = 1;
export const AI_SCORING_CRITERION_MAX_SCORE_MAX = 100;
export const AI_SCORING_CRITERION_DEFAULT_MAX_SCORE = 10;

export const AI_GENERATE_TITLE_MAX_LENGTH = 200;
export const AI_GENERATE_DESCRIPTION_MAX_LENGTH = 15000;
export const AI_GENERATE_DEPARTMENT_MAX_LENGTH = 120;
export const AI_GENERATE_META_MAX_LENGTH = 60;
export const AI_GENERATE_QUESTIONS_MIN = 1;
export const AI_GENERATE_QUESTIONS_MAX = 8;
export const AI_GENERATE_CRITERIA_MIN = 3;
export const AI_GENERATE_CRITERIA_MAX = 8;
export const AI_GENERATE_DEFAULT_COUNT = 5;

export const AI_CV_MAX_EXTRACTED_CHARS = 12000;

export const AI_DEFAULT_CRITERIA_WEIGHTS = {
  skills: 40,
  experience: 30,
  screening: 20,
  presentation: 10,
} as const;

export const AI_SCORE_FILTER_THRESHOLDS = {
  excellentMin: 80,
  goodMin: 60,
  goodMax: 79,
} as const;
