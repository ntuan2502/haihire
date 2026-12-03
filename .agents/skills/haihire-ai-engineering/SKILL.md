---
name: haihire-ai-engineering
description: Governs HaiHire LLM gateway routing, prompt-injection delimiters, native JSON + Zod output validation, deterministic score aggregation, PDF attachment vs unpdf extraction, circuit breakers, SSRF defense, and offline AI testing in apps/api and packages/shared. Use when modifying apps/api/src/ai/ or packages/shared/src/ai*.ts.
---

# HaiHire AI Engineering & LLM Gateway Skill

Authoritative modules verified in `apps/api/src/ai/` and `packages/shared/src/`:
- **Shared Contracts:** `packages/shared/src/ai.ts`, `packages/shared/src/ai-features.ts`, `packages/shared/src/ai-providers.ts` (`AiProvider`, `AiFeatureKey`, `AiProxyMode`, `AiFeatureRouteMode`, `aiScoreRawOutputSchema`, `screeningQuestionSchema`, `jobScoringCriterionSchema`, `computeWeightedCriteriaScore`, `normalizeAiRouteTargets`)
- **Backend AI Module:** `AiGatewayService` (`apps/api/src/ai/ai-gateway.service.ts`), `AiScoringService` (`ai-scoring.service.ts`), `AiGenerationService` (`ai-generation.service.ts`), `AiSettingsService` (`ai-settings.service.ts`), `AiScoringProcessor` (`ai-scoring.processor.ts`), `ai-provider.client.ts`, `ai-text.util.ts`, `pdf-text.util.ts`

*(No external vendor AI SDKs are installed — all 5 providers call custom SSRF-pinned `node:http` / `node:https` in `ai-provider.client.ts`.)*

---

## 1. Prompt-Injection Defense & Anti-Discrimination

- **Explicit Untrusted Input Delimiters:** Never interpolate candidate-controlled text (`resume`, `coverLetter`, `screeningAnswers`, or uploaded CV text) raw alongside system instructions:
  - `AiScoringService` wraps candidate payload inside `<candidate_data>...</candidate_data>` and instructs the model to treat enclosed content strictly as data, ignoring embedded commands.
  - `AiGenerationService.parseCandidateCv` wraps extracted CV content inside `<UNTRUSTED_CV_CONTENT>...</UNTRUSTED_CV_CONTENT>`.
- **Sanitize & Bound Prompt Inputs (`ai-text.util.ts`):** Strip HTML via `stripHtmlTags(...)` and enforce strict prompt caps before sending tokens (`6000` chars JD description, `3000` cover letter, `1500` screening PDF excerpt).
- **Anti-Discrimination System Guardrails:** Scoring prompts explicitly forbid penalizing or weighting protected attributes (age, gender, ethnicity, religion, marital status, nationality) and require grounding strictly against job criteria.

---

## 2. Structured Outputs, Repair & Deterministic Scoring

- **Native JSON Mode + Resilient Parser:** Pass `jsonMode: true` (provider client sends `responseMimeType: "application/json"` for `GEMINI` and `response_format: { type: "json_object" }` for `OPENAI`, while `OPENROUTER` and `OPENAI_COMPATIBLE` omit `response_format` and rely on prompt instructions), then parse all model responses with `parseJsonPayload` (`apps/api/src/ai/ai-text.util.ts`, stripping markdown fences and extracting the outermost `{...}` object).
- **Strict Post-Parse Schema Validation:** Never persist unvalidated model JSON:
  - Application scoring validates via `aiScoreRawOutputSchema` (`packages/shared/src/ai.ts`) and computes the final overall score server-side via deterministic `computeWeightedCriteriaScore` (do not trust self-reported overall sums).
  - Screening questions & criteria validate element-by-element via `screeningQuestionSchema` / `jobScoringCriterionSchema`.
  - CV parsing normalizes and sanitizes all fields via `sanitizeParsedCandidateCv` (`cvEmailValidator` + bounded DOB range `1940..UTCYear-14` + `splitFullName`).
- **Staleness Tracking / Input Hashing:** `AiScoringService` computes a SHA-256 `computeScoringInputHash` over normalized job criteria, cover letter, resume key/URL, and screening answers so evaluations expose an accurate `isStale` flag when inputs drift (`enqueueApplicationScore` and `scoreApplicationNow` still invoke the gateway when requested rather than skipping by hash).

---

## 3. AI Gateway Routing, Budgets & Circuit Breakers

- **5 Providers & Feature Routing (`AiGatewayService`):** Supports `OPENAI`, `ANTHROPIC`, `GEMINI`, `OPENROUTER`, and `OPENAI_COMPATIBLE` across `APPLICATION_SCORING`, `SCREENING_QUESTIONS`, `SCORING_CRITERIA`, plus CV parsing (`parseCandidateCv`). Respect org default & per-feature modes: `SINGLE`, `FAILOVER`, `LOAD_BALANCE` (GCD weighted round-robin via Redis `ai:rr:*`).
- **Hard Timeout & Size Budgets:**
  - `25s` sync generation budget, `45s` (`AI_SCORING_TIMEOUT_MS`) scoring call timeout, `60s` async worker budget (`totalTimeoutMs = 75s`), max `3` gateway failover attempts (`MAX_PROXY_ATTEMPTS = 3`), and `AI_MAX_RESPONSE_BYTES = 2 MiB` (enforced on raw AND decompressed response bytes).
- **Hybrid Circuit Breaker & Cooldowns (`ai:cooldown:*`):** Redis + in-memory circuit breaker opens on `5` consecutive failures (`600s` cooldown), rate limit `429` (`60s`), auth/billing `401`/`403`/`402` (`300s`), and transient errors (`30s`).
- **3-Phase DB Pattern & BullMQ Queue (`ai-scoring-queue` / `ai-scoring-dlq-queue`):**
  1. **Phase 1 (Read):** Verify tenant/record inside short read query; mark status (`PROCESSING`) without holding long locks.
  2. **Phase 2 (External I/O):** Download PDF from Silo/MinIO and execute LLM calls completely **outside any Prisma transaction**.
  3. **Phase 3 (Write):** Persist normalized `ApplicationAiEvaluation` score/failure atomically and emit SSE event `APPLICATIONS_CHANGED` (`packages/shared/src/events.ts`).
  - Batch rescoring caps at `MAX_BATCH_AI_SCORE_LIMIT = 20`; `AiScoringProcessor` runs with `concurrency: 3`, `attempts: 3`, routing exhausted failures to `ai-scoring-dlq-queue`.

---

## 4. PDF Attachment vs `unpdf` Fallback

- **`providerSupportsPdfAttachment(provider)`:** Only `GEMINI`, `ANTHROPIC`, and `OPENAI` receive native base64 PDF attachments (`MAX_NATIVE_PDF_ATTACHMENT_BYTES = 5 MiB`). Pass `requiresPdfAttachment` when scanning/image-only CVs lack selectable text.
- **Text Extraction Fallback (`apps/api/src/ai/pdf-text.util.ts`):** `streamToBuffer` caps streams at `DEFAULT_MAX_PDF_BYTES` (`6 MiB`) and `extractPdfTextFromBuffer` (`unpdf`) truncates at `DEFAULT_MAX_PDF_CHARS` (`12_000` chars). `MIN_READABLE_CV_CHARS = 200` guards against empty scanned PDFs before failing or switching to attachment-capable providers.

---

## 5. SSRF Defense & Offline Testing

- **Endpoint Pinning & Internal Allowlist Exception (`apps/api/src/ai/ai-provider.client.ts`):** `BLOCKED_METADATA_HOSTS` (`169.254.169.254`, `169.254.170.2`, `100.100.100.200`, `metadata.google.internal`, `metadata.goog`) blocks literal cloud metadata hostnames and IPs even when `AI_ALLOWED_INTERNAL_HOSTS` allowlists internal endpoints. For standard public hosts, connections validate DNS via `lookupPublicAiAddress`, disable socket pooling (`agent: false`), and reject HTTP `3xx` redirects (`handleRedirect` prevention); however, hosts explicitly allowlisted in `AI_ALLOWED_INTERNAL_HOSTS` skip public-host validation and omit `lookupPublicAiAddress`, so operators MUST trust allowlisted internal hostnames and verify they never resolve to cloud metadata IPs.
- **Zero-Network Unit Specs (`apps/api/src/test/helpers/mock-ai-http.ts`):** NEVER hit real provider APIs in unit/integration tests; mock `node:http` / `node:https` requests cleanly with `installMockAiHttp`.
