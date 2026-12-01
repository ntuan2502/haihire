-- Add CV_PARSING value to AiFeatureKey enum for /candidates/new AI CV extraction routing
ALTER TYPE "AiFeatureKey" ADD VALUE IF NOT EXISTS 'CV_PARSING';
