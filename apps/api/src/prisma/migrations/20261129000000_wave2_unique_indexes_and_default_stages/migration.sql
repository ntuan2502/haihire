-- Wave 2 [H-07]: Enforce unique indexes on lazy-seeded system email templates
-- and default job pipeline stages so concurrent requests cannot create duplicates.

-- Reconcile duplicate system email templates before indexing:
-- 1) Pick 1 canonical survivor per (organizationId, type), prioritizing enabled flow
--    references, any flow reference, edited templates, then earliest creation.
-- 2) Reassign email_flow_config.templateId and email_log.templateId to the survivor
--    so enabled/configured flows never lose their template reference via ON DELETE SET NULL.
-- 3) Delete only the redundant duplicate rows.
CREATE TEMP TABLE "_wave2_email_template_map" ON COMMIT DROP AS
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

CREATE UNIQUE INDEX IF NOT EXISTS "uq_email_template_org_type_system"
  ON "email_template" ("organizationId", "type")
  WHERE "isSystem" = true;

ALTER TABLE "pipeline_stage"
  ADD COLUMN IF NOT EXISTS "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- Reconcile duplicate canonical seeded default stages (including legacy rows created
-- before isDefault existed) while leaving custom stages untouched:
-- 1) Identify seeded defaults by canonical (name, category, orderIndex, isTerminal)
--    identity (or pre-existing isDefault = true) for job-scoped stages.
-- 2) Transfer application.stageId references to the retained canonical row, mark
--    the retained row isDefault = true, and remove duplicate copies.
CREATE TEMP TABLE "_wave2_pipeline_stage_plan" ON COMMIT DROP AS
WITH canonical_defaults ("name", "category", "orderIndex", "isTerminal") AS (
  VALUES
    ('Applied', 'APPLIED'::"ApplicationStage", 0, false),
    ('Screening', 'SCREENING'::"ApplicationStage", 1, false),
    ('Interview', 'INTERVIEW'::"ApplicationStage", 2, false),
    ('Offer', 'OFFER'::"ApplicationStage", 3, false),
    ('Hired', 'HIRED'::"ApplicationStage", 4, true),
    ('Rejected', 'REJECTED'::"ApplicationStage", 5, true)
),
matched_defaults AS (
  SELECT
    ps."id",
    ps."organizationId",
    ps."jobId",
    ps."category",
    ps."isDefault",
    ps."createdAt"
  FROM "pipeline_stage" ps
  WHERE ps."jobId" IS NOT NULL
    AND (
      ps."isDefault" = true
      OR EXISTS (
        SELECT 1
        FROM canonical_defaults cd
        WHERE cd."name" = ps."name"
          AND cd."category" = ps."category"
          AND cd."orderIndex" = ps."orderIndex"
          AND cd."isTerminal" = ps."isTerminal"
      )
    )
),
ranked_defaults AS (
  SELECT
    md."id",
    md."organizationId",
    md."jobId",
    md."category",
    ROW_NUMBER() OVER (
      PARTITION BY md."organizationId", md."jobId", md."category"
      ORDER BY
        md."isDefault" DESC,
        EXISTS (
          SELECT 1
          FROM "application" a
          WHERE a."stageId" = md."id"
            AND a."organizationId" = md."organizationId"
        ) DESC,
        md."createdAt" ASC,
        md."id" ASC
    ) AS rn
  FROM matched_defaults md
),
survivors AS (
  SELECT "organizationId", "jobId", "category", "id" AS survivor_id
  FROM ranked_defaults
  WHERE rn = 1
)
SELECT
  rd."id" AS stage_id,
  s.survivor_id,
  (rd.rn = 1) AS is_survivor
FROM ranked_defaults rd
JOIN survivors s
  ON s."organizationId" = rd."organizationId"
 AND s."jobId" = rd."jobId"
 AND s."category" = rd."category";

UPDATE "application" a
SET "stageId" = p.survivor_id
FROM "_wave2_pipeline_stage_plan" p
WHERE p.is_survivor = false
  AND a."stageId" = p.stage_id;

UPDATE "pipeline_stage" ps
SET "isDefault" = true
FROM "_wave2_pipeline_stage_plan" p
WHERE p.is_survivor = true
  AND ps."id" = p.stage_id
  AND ps."isDefault" = false;

DELETE FROM "pipeline_stage" ps
USING "_wave2_pipeline_stage_plan" p
WHERE p.is_survivor = false
  AND ps."id" = p.stage_id;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_pipeline_stage_default_job_category"
  ON "pipeline_stage" ("organizationId", "jobId", "category")
  WHERE "isDefault" = true AND "jobId" IS NOT NULL;
