-- Wave 2 [H-07]: Enforce unique indexes on lazy-seeded system email templates
-- and default job pipeline stages so concurrent requests cannot create duplicates.

-- Reconcile duplicate system email templates atomically under table locks:
-- 1) Acquire SHARE ROW EXCLUSIVE locks so live writers cannot reference duplicate templates
--    between remap and deletion.
-- 2) Pick 1 canonical survivor per (organizationId, type), prioritizing enabled flow
--    references, any flow reference, edited templates, then earliest creation.
-- 3) Reassign email_flow_config.templateId and email_log.templateId to the survivor
--    before deleting redundant duplicate rows and creating the partial unique index.
DO $$
BEGIN
  LOCK TABLE "email_template", "email_flow_config", "email_log" IN SHARE ROW EXCLUSIVE MODE;

  DROP TABLE IF EXISTS "_wave2_email_template_map";

  CREATE TEMP TABLE "_wave2_email_template_map" AS
  WITH ranked_templates AS (
    SELECT
      t."id",
      t."organizationId",
      t."type",
      ROW_NUMBER() OVER (
        PARTITION BY t."organizationId", t."type"
        ORDER BY
          EXISTS (
            SELECT 1
            FROM "email_flow_config" f
            WHERE f."templateId" = t."id"
              AND f."organizationId" = t."organizationId"
              AND f."enabled" = true
          ) DESC,
          EXISTS (
            SELECT 1
            FROM "email_flow_config" f
            WHERE f."templateId" = t."id"
              AND f."organizationId" = t."organizationId"
          ) DESC,
          (t."updatedAt" > t."createdAt") DESC,
          t."createdAt" ASC,
          t."id" ASC
      ) AS rn
    FROM "email_template" t
    WHERE t."isSystem" = true
  ),
  survivors AS (
    SELECT "organizationId", "type", "id" AS survivor_id
    FROM ranked_templates
    WHERE rn = 1
  )
  SELECT rt."id" AS duplicate_id, s.survivor_id
  FROM ranked_templates rt
  JOIN survivors s
    ON s."organizationId" = rt."organizationId"
   AND s."type" = rt."type"
  WHERE rt.rn > 1;

  UPDATE "email_flow_config" f
  SET "templateId" = m.survivor_id
  FROM "_wave2_email_template_map" m
  WHERE f."templateId" = m.duplicate_id;

  UPDATE "email_log" l
  SET "templateId" = m.survivor_id
  FROM "_wave2_email_template_map" m
  WHERE l."templateId" = m.duplicate_id;

  DELETE FROM "email_template" t
  USING "_wave2_email_template_map" m
  WHERE t."id" = m.duplicate_id;

  DROP TABLE IF EXISTS "_wave2_email_template_map";

  CREATE UNIQUE INDEX IF NOT EXISTS "uq_email_template_org_type_system"
    ON "email_template" ("organizationId", "type")
    WHERE "isSystem" = true;
END $$;

ALTER TABLE "pipeline_stage"
  ADD COLUMN IF NOT EXISTS "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- Reconcile default job-scoped pipeline stages without deleting custom or ambiguous rows:
-- 1) Acquire SHARE ROW EXCLUSIVE lock on pipeline_stage so stage writers cannot race
--    reconciliation or partial unique index creation (application rows are not mutated here).
-- 2) If multiple rows already have isDefault = true for (organizationId, jobId, category),
--    keep one survivor (preferring application-referenced, earliest createdAt, smallest id)
--    and demote the rest to isDefault = false (preserving all rows and assignments).
-- 3) Otherwise, mark a row isDefault = true ONLY when there is a single unambiguous,
--    unedited seeded candidate (canonical fields + color IS NULL + version = 1 +
--    updatedAt = createdAt) and no competing row with those canonical fields.
-- 4) Install the partial unique index across (organizationId, jobId, category).
DO $$
BEGIN
  LOCK TABLE "pipeline_stage" IN SHARE ROW EXCLUSIVE MODE;

  WITH ranked_existing_defaults AS (
    SELECT
      ps."id",
      ROW_NUMBER() OVER (
        PARTITION BY ps."organizationId", ps."jobId", ps."category"
        ORDER BY
          EXISTS (
            SELECT 1
            FROM "application" a
            WHERE a."stageId" = ps."id"
              AND a."organizationId" = ps."organizationId"
          ) DESC,
          ps."createdAt" ASC,
          ps."id" ASC
      ) AS rn
    FROM "pipeline_stage" ps
    WHERE ps."jobId" IS NOT NULL
      AND ps."isDefault" = true
  )
  UPDATE "pipeline_stage" ps
  SET "isDefault" = false
  FROM ranked_existing_defaults r
  WHERE ps."id" = r."id"
    AND r.rn > 1;

  WITH canonical_defaults ("name", "category", "orderIndex", "isTerminal") AS (
    VALUES
      ('Applied', 'APPLIED'::"ApplicationStage", 0, false),
      ('Screening', 'SCREENING'::"ApplicationStage", 1, false),
      ('Interview', 'INTERVIEW'::"ApplicationStage", 2, false),
      ('Offer', 'OFFER'::"ApplicationStage", 3, false),
      ('Hired', 'HIRED'::"ApplicationStage", 4, true),
      ('Rejected', 'REJECTED'::"ApplicationStage", 5, true)
  ),
  categories_with_default AS (
    SELECT DISTINCT ps."organizationId", ps."jobId", ps."category"
    FROM "pipeline_stage" ps
    WHERE ps."jobId" IS NOT NULL
      AND ps."isDefault" = true
  ),
  canonical_matches AS (
    SELECT
      ps."id",
      ps."organizationId",
      ps."jobId",
      ps."category",
      (
        ps."color" IS NULL
        AND ps."version" = 1
        AND ps."updatedAt" = ps."createdAt"
      ) AS is_unedited_seed
    FROM "pipeline_stage" ps
    JOIN canonical_defaults cd
      ON cd."name" = ps."name"
     AND cd."category" = ps."category"
     AND cd."orderIndex" = ps."orderIndex"
     AND cd."isTerminal" = ps."isTerminal"
    WHERE ps."jobId" IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM categories_with_default cwd
        WHERE cwd."organizationId" = ps."organizationId"
          AND cwd."jobId" = ps."jobId"
          AND cwd."category" = ps."category"
      )
  ),
  unambiguous_candidates AS (
    SELECT
      MIN(cm."id") AS target_id
    FROM canonical_matches cm
    GROUP BY cm."organizationId", cm."jobId", cm."category"
    HAVING COUNT(*) = 1
       AND BOOL_AND(cm.is_unedited_seed)
  )
  UPDATE "pipeline_stage" ps
  SET "isDefault" = true
  FROM unambiguous_candidates uc
  WHERE ps."id" = uc.target_id
    AND ps."isDefault" = false;

  CREATE UNIQUE INDEX IF NOT EXISTS "uq_pipeline_stage_default_job_category"
    ON "pipeline_stage" ("organizationId", "jobId", "category")
    WHERE "isDefault" = true AND "jobId" IS NOT NULL;
END $$;
