import { useState, useEffect, useRef } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import {
  AI_SCORING_CRITERION_DEFAULT_MAX_SCORE,
  AI_SCORING_CRITERION_DESC_MAX_LENGTH,
  AI_SCORING_CRITERION_KEY_MAX_LENGTH,
  AI_SCORING_CRITERION_TITLE_MAX_LENGTH,
  MAX_JOB_SCORING_CRITERIA,
  MAX_SCREENING_FILE_QUESTIONS,
  MAX_SCREENING_QUESTIONS,
  SCREENING_QUESTION_MAX_OPTIONS,
  SCREENING_QUESTION_OPTION_MAX_LENGTH,
  SCREENING_QUESTION_TEXT_MAX_LENGTH,
} from "@haihire/shared";
import {
  DEFAULT_JOB_APPLICATION_FORM_CONFIG,
  normalizeJobApplicationFormConfig,
  normalizeJobScoringConfig,
  type ApplicationFormFieldMode,
  type Job,
  type JobType,
  type SalaryPeriod,
  type WorkplaceType,
  type ExperienceLevel,
} from "@/types";
import { getActiveDefaultCurrency } from "@/lib/utils";
import { formatDateOnlyForInput } from "@/lib/jobs";
import {
  type ScreeningQuestion,
  type ScoringCriterion,
  parseSalaryRange,
} from "../types";

function generateQuestionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `q_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function useJobWizardFormState(initialJob?: Job | null) {
  // STEP 1: Job Details State
  const [jobTitle, setJobTitle] = useState(initialJob?.title || "");
  const [department, setDepartment] = useState(initialJob?.department || "");
  const [location, setLocation] = useState(initialJob?.location || "");
  const [postalCode, setPostalCode] = useState(initialJob?.postalCode || "");
  const [employmentType, setEmploymentType] = useState<JobType | "">(
    (initialJob?.type as JobType) || "",
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel | "">(
    (initialJob?.experienceLevel as ExperienceLevel) || "",
  );
  const [workplace, setWorkplace] = useState<WorkplaceType | "">(
    (initialJob?.workplace as WorkplaceType) || "",
  );

  // Schedule & Headcount
  const [scheduleOpen, setScheduleOpen] = useState(
    Boolean(
      initialJob?.applicationDeadline ||
      initialJob?.startDate ||
      (initialJob?.openings && initialJob.openings > 1),
    ),
  );
  const [applicationDeadline, setApplicationDeadline] = useState(
    formatDateOnlyForInput(initialJob?.applicationDeadline),
  );
  const [startDate, setStartDate] = useState(
    formatDateOnlyForInput(initialJob?.startDate),
  );
  const [openings, setOpenings] = useState(String(initialJob?.openings ?? 1));

  // Compensation state
  const hasInitialSalary = Boolean(
    initialJob?.salaryRange ||
    initialJob?.salaryNegotiable ||
    initialJob?.salaryMin != null ||
    initialJob?.salaryMax != null,
  );
  const initialSalary = parseSalaryRange(initialJob);
  const [compensationOpen, setCompensationOpen] = useState(hasInitialSalary);
  const [payNegotiable, setPayNegotiable] = useState(initialSalary.negotiable);
  const [minSalary, setMinSalary] = useState(initialSalary.min);
  const [maxSalary, setMaxSalary] = useState(initialSalary.max);
  const [currency, setCurrency] = useState<string | null>(
    initialSalary.currency ??
      initialJob?.salaryCurrency ??
      (!initialJob && !initialSalary.negotiable
        ? getActiveDefaultCurrency()
        : null),
  );
  const [salaryPer, setSalaryPer] = useState<SalaryPeriod | null>(
    initialSalary.per,
  );

  // Description
  const [description, setDescription] = useState(initialJob?.description || "");
  const [formError, setFormError] = useState<string | null>(null);

  // STEP 2: Application Form State
  const initialFormConfig = normalizeJobApplicationFormConfig(
    initialJob?.applicationFormConfig,
  );
  const [phoneSetting, setPhoneSetting] = useState<ApplicationFormFieldMode>(
    initialFormConfig.phone,
  );
  const [resumeSetting, setResumeSetting] = useState<ApplicationFormFieldMode>(
    initialFormConfig.resume,
  );
  const [coverLetterSetting, setCoverLetterSetting] =
    useState<ApplicationFormFieldMode>(initialFormConfig.coverLetter);
  const [screeningQuestions, setScreeningQuestions] = useState<
    ScreeningQuestion[]
  >(initialFormConfig.screeningQuestions);

  // STEP 3: Candidate Scoring State
  const initialScoringConfig = normalizeJobScoringConfig(
    initialJob?.scoringConfig,
  );
  const [criteria, setCriteria] = useState<ScoringCriterion[]>(
    initialScoringConfig.criteria,
  );
  const [autoScoreApplicants, setAutoScoreApplicants] = useState(
    initialScoringConfig.autoScore,
  );
  const [isAddingCriterion, setIsAddingCriterion] = useState(false);
  const [newCriterionTitle, setNewCriterionTitle] = useState("");
  const [newCriterionDesc, setNewCriterionDesc] = useState("");
  const [newCriterionCategory, setNewCriterionCategory] = useState<
    "Experience" | "Technical" | "Soft Skills" | "Custom"
  >("Custom");

  // STEP 4: Publish & Distribute State
  const [publishMode, setPublishMode] = useState<
    "publish" | "draft" | "closed"
  >(
    !initialJob || initialJob.status === "PUBLISHED"
      ? "publish"
      : initialJob.status === "CLOSED"
        ? "closed"
        : "draft",
  );

  const syncedJobIdRef = useRef<string | null>(initialJob?.id ?? null);
  const syncedStatusRef = useRef<string | undefined>(initialJob?.status);

  // Synchronize state only when the edited job identity changes, avoiding wiping user edits on refetch
  useEffect(() => {
    if (!initialJob) return;

    if (initialJob.id !== syncedJobIdRef.current) {
      syncedJobIdRef.current = initialJob.id;
      syncedStatusRef.current = initialJob.status;
      setJobTitle(initialJob.title || "");
      setDepartment(initialJob.department || "");
      setLocation(initialJob.location || "");
      setPostalCode(initialJob.postalCode || "");
      setEmploymentType((initialJob.type as JobType) || "");
      setExperienceLevel((initialJob.experienceLevel as ExperienceLevel) || "");
      setWorkplace((initialJob.workplace as WorkplaceType) || "");
      setScheduleOpen(
        Boolean(
          initialJob.applicationDeadline ||
          initialJob.startDate ||
          (initialJob.openings && initialJob.openings > 1),
        ),
      );
      setApplicationDeadline(
        formatDateOnlyForInput(initialJob.applicationDeadline),
      );
      setStartDate(formatDateOnlyForInput(initialJob.startDate));
      setOpenings(String(initialJob.openings ?? 1));
      setDescription(initialJob.description || "");

      if (initialJob.status === "PUBLISHED") {
        setPublishMode("publish");
      } else if (initialJob.status === "CLOSED") {
        setPublishMode("closed");
      } else {
        setPublishMode("draft");
      }

      if (
        initialJob.salaryRange ||
        initialJob.salaryNegotiable ||
        initialJob.salaryMin != null ||
        initialJob.salaryMax != null
      ) {
        setCompensationOpen(true);
        const parsed = parseSalaryRange(initialJob);
        setPayNegotiable(parsed.negotiable);
        setMinSalary(parsed.min);
        setMaxSalary(parsed.max);
        setCurrency(parsed.currency ?? initialJob.salaryCurrency ?? null);
        setSalaryPer(parsed.per);
      } else {
        setCompensationOpen(false);
        setPayNegotiable(false);
        setMinSalary("");
        setMaxSalary("");
        setCurrency(null);
        setSalaryPer(null);
      }
      const nextFormConfig = normalizeJobApplicationFormConfig(
        initialJob.applicationFormConfig,
      );
      setPhoneSetting(nextFormConfig.phone);
      setResumeSetting(nextFormConfig.resume);
      setCoverLetterSetting(nextFormConfig.coverLetter);
      setScreeningQuestions(nextFormConfig.screeningQuestions);
      const nextScoringConfig = normalizeJobScoringConfig(
        initialJob.scoringConfig,
      );
      setCriteria(nextScoringConfig.criteria);
      setAutoScoreApplicants(nextScoringConfig.autoScore);
      return;
    }

    if (initialJob.status !== syncedStatusRef.current) {
      syncedStatusRef.current = initialJob.status;
      if (initialJob.status === "PUBLISHED") {
        setPublishMode("publish");
      } else if (initialJob.status === "CLOSED") {
        setPublishMode("closed");
      } else {
        setPublishMode("draft");
      }
    }
  }, [initialJob]);

  const handleAddScreeningQuestion = (
    question: Omit<ScreeningQuestion, "id">,
  ) => {
    const trimmedText = question.text
      .trim()
      .slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH);
    if (!trimmedText) return;
    setScreeningQuestions((prev) => {
      if (prev.length >= MAX_SCREENING_QUESTIONS) return prev;
      if (
        question.type === "file_upload" &&
        prev.filter((q) => q.type === "file_upload").length >=
          MAX_SCREENING_FILE_QUESTIONS
      ) {
        return prev;
      }
      const newQ: ScreeningQuestion = {
        id: generateQuestionId(),
        text: trimmedText,
        type: question.type,
        required: question.required,
        ...(question.options && question.options.length > 0
          ? {
              options: question.options
                .map((opt) =>
                  opt.trim().slice(0, SCREENING_QUESTION_OPTION_MAX_LENGTH),
                )
                .filter(Boolean)
                .slice(0, SCREENING_QUESTION_MAX_OPTIONS),
            }
          : {}),
      };
      return [...prev, newQ];
    });
  };

  const handleUpdateScreeningQuestion = (
    id: string,
    patch: Omit<ScreeningQuestion, "id">,
  ) => {
    const trimmedText = patch.text
      .trim()
      .slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH);
    if (!trimmedText) return;
    setScreeningQuestions((prev) => {
      const existing = prev.find((q) => q.id === id);
      const isAlreadyFileUpload = existing?.type === "file_upload";
      const currentFileCount = prev.filter(
        (q) => q.type === "file_upload",
      ).length;
      if (
        patch.type === "file_upload" &&
        !isAlreadyFileUpload &&
        currentFileCount >= MAX_SCREENING_FILE_QUESTIONS
      ) {
        return prev;
      }
      return prev.map((q) =>
        q.id === id
          ? {
              id,
              text: trimmedText,
              type: patch.type,
              required: patch.required,
              ...(patch.options && patch.options.length > 0
                ? {
                    options: patch.options
                      .map((opt) =>
                        opt
                          .trim()
                          .slice(0, SCREENING_QUESTION_OPTION_MAX_LENGTH),
                      )
                      .filter(Boolean)
                      .slice(0, SCREENING_QUESTION_MAX_OPTIONS),
                  }
                : {}),
            }
          : q,
      );
    });
  };

  const handleBulkAddScreeningQuestions = (
    items: Array<Omit<ScreeningQuestion, "id">>,
  ) => {
    const valid = items
      .map((item) => ({
        id: generateQuestionId(),
        text: item.text.trim().slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH),
        type: item.type,
        required: item.required,
        ...(item.options && item.options.length > 0
          ? {
              options: item.options
                .map((opt) =>
                  opt.trim().slice(0, SCREENING_QUESTION_OPTION_MAX_LENGTH),
                )
                .filter(Boolean)
                .slice(0, SCREENING_QUESTION_MAX_OPTIONS),
            }
          : {}),
      }))
      .filter((item) => item.text.length > 0);
    if (valid.length === 0) return;
    setScreeningQuestions((prev) => {
      let fileCount = prev.filter((q) => q.type === "file_upload").length;
      const accepted: ScreeningQuestion[] = [];
      for (const item of valid) {
        if (prev.length + accepted.length >= MAX_SCREENING_QUESTIONS) break;
        if (item.type === "file_upload") {
          if (fileCount >= MAX_SCREENING_FILE_QUESTIONS) continue;
          fileCount += 1;
        }
        accepted.push(item);
      }
      return accepted.length > 0 ? [...prev, ...accepted] : prev;
    });
  };

  const handleReorderScreeningQuestions = (
    activeId: string,
    overId: string,
  ) => {
    if (activeId === overId) return;
    setScreeningQuestions((prev) => {
      const oldIndex = prev.findIndex((q) => q.id === activeId);
      const newIndex = prev.findIndex((q) => q.id === overId);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const handleRemoveQuestion = (id: string) => {
    setScreeningQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleAddCriterion = () => {
    const trimmedTitle = newCriterionTitle
      .trim()
      .slice(0, AI_SCORING_CRITERION_TITLE_MAX_LENGTH);
    if (!trimmedTitle) return;
    setCriteria((prev) => {
      if (prev.length >= MAX_JOB_SCORING_CRITERIA) return prev;
      const newCrit: ScoringCriterion = {
        id: "crit_" + Date.now(),
        title: trimmedTitle,
        category: newCriterionCategory,
        description:
          newCriterionDesc
            .trim()
            .slice(0, AI_SCORING_CRITERION_DESC_MAX_LENGTH) ||
          "Criterion evaluation requirement.",
        weight: 50,
        maxScore: AI_SCORING_CRITERION_DEFAULT_MAX_SCORE,
        key:
          trimmedTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, AI_SCORING_CRITERION_KEY_MAX_LENGTH) || "criterion",
      };
      return [...prev, newCrit];
    });
    setNewCriterionTitle("");
    setNewCriterionDesc("");
    setIsAddingCriterion(false);
  };

  const handleUpdateWeight = (id: string, weight: number) => {
    setCriteria((prev) =>
      prev.map((c) => (c.id === id ? { ...c, weight } : c)),
    );
  };

  const handleRemoveCriterion = (id: string) => {
    setCriteria((prev) => prev.filter((c) => c.id !== id));
  };

  const handleClearCriteria = () => {
    setCriteria([]);
  };

  const handleReplaceCriteria = (next: ScoringCriterion[]) => {
    setCriteria(next.slice(0, MAX_JOB_SCORING_CRITERIA));
  };

  const resetForm = () => {
    setJobTitle("");
    setDepartment("");
    setLocation("");
    setPostalCode("");
    setEmploymentType("");
    setExperienceLevel("");
    setWorkplace("");
    setScheduleOpen(false);
    setApplicationDeadline("");
    setStartDate("");
    setOpenings("1");
    setDescription("");
    setCompensationOpen(false);
    setPayNegotiable(false);
    setMinSalary("");
    setMaxSalary("");
    setCurrency(getActiveDefaultCurrency());
    setSalaryPer(null);
    setPhoneSetting(DEFAULT_JOB_APPLICATION_FORM_CONFIG.phone);
    setResumeSetting(DEFAULT_JOB_APPLICATION_FORM_CONFIG.resume);
    setCoverLetterSetting(DEFAULT_JOB_APPLICATION_FORM_CONFIG.coverLetter);
    setScreeningQuestions([]);
    setCriteria([]);
    setAutoScoreApplicants(false);
  };

  const isDirty = initialJob
    ? jobTitle !== (initialJob.title || "") ||
      department !== (initialJob.department || "") ||
      location !== (initialJob.location || "") ||
      postalCode !== (initialJob.postalCode || "") ||
      employmentType !== ((initialJob.type as JobType) || "") ||
      experienceLevel !==
        ((initialJob.experienceLevel as ExperienceLevel) || "") ||
      workplace !== ((initialJob.workplace as WorkplaceType) || "") ||
      applicationDeadline !==
        formatDateOnlyForInput(initialJob.applicationDeadline) ||
      startDate !== formatDateOnlyForInput(initialJob.startDate) ||
      openings !== String(initialJob.openings ?? 1) ||
      payNegotiable !== initialSalary.negotiable ||
      minSalary !== initialSalary.min ||
      maxSalary !== initialSalary.max ||
      currency !==
        (initialSalary.currency ?? initialJob.salaryCurrency ?? null) ||
      salaryPer !== initialSalary.per ||
      description !== (initialJob.description || "") ||
      phoneSetting !== initialFormConfig.phone ||
      resumeSetting !== initialFormConfig.resume ||
      coverLetterSetting !== initialFormConfig.coverLetter ||
      JSON.stringify(screeningQuestions) !==
        JSON.stringify(initialFormConfig.screeningQuestions) ||
      JSON.stringify(criteria) !==
        JSON.stringify(initialScoringConfig.criteria) ||
      autoScoreApplicants !== initialScoringConfig.autoScore ||
      publishMode !==
        (initialJob.status === "PUBLISHED"
          ? "publish"
          : initialJob.status === "CLOSED"
            ? "closed"
            : "draft")
    : Boolean(
        jobTitle.trim() ||
        department.trim() ||
        location.trim() ||
        postalCode.trim() ||
        employmentType ||
        experienceLevel ||
        workplace ||
        applicationDeadline ||
        startDate ||
        openings !== "1" ||
        payNegotiable ||
        minSalary ||
        maxSalary ||
        description.trim() ||
        screeningQuestions.length > 0 ||
        criteria.length > 0 ||
        autoScoreApplicants,
      );

  return {
    isDirty,
    jobTitle,
    setJobTitle,
    department,
    setDepartment,
    location,
    setLocation,
    postalCode,
    setPostalCode,
    employmentType,
    setEmploymentType,
    experienceLevel,
    setExperienceLevel,
    workplace,
    setWorkplace,
    scheduleOpen,
    setScheduleOpen,
    applicationDeadline,
    setApplicationDeadline,
    startDate,
    setStartDate,
    openings,
    setOpenings,
    compensationOpen,
    setCompensationOpen,
    payNegotiable,
    setPayNegotiable,
    minSalary,
    setMinSalary,
    maxSalary,
    setMaxSalary,
    currency,
    setCurrency,
    salaryPer,
    setSalaryPer,
    description,
    setDescription,
    formError,
    setFormError,
    phoneSetting,
    setPhoneSetting,
    resumeSetting,
    setResumeSetting,
    coverLetterSetting,
    setCoverLetterSetting,
    screeningQuestions,
    setScreeningQuestions,
    handleAddScreeningQuestion,
    handleUpdateScreeningQuestion,
    handleBulkAddScreeningQuestions,
    handleReorderScreeningQuestions,
    handleRemoveQuestion,
    criteria,
    setCriteria,
    autoScoreApplicants,
    setAutoScoreApplicants,
    isAddingCriterion,
    setIsAddingCriterion,
    newCriterionTitle,
    setNewCriterionTitle,
    newCriterionDesc,
    setNewCriterionDesc,
    newCriterionCategory,
    setNewCriterionCategory,
    handleAddCriterion,
    handleUpdateWeight,
    handleRemoveCriterion,
    handleClearCriteria,
    handleReplaceCriteria,
    publishMode,
    setPublishMode,
    resetForm,
  };
}

export type JobWizardFormState = ReturnType<typeof useJobWizardFormState>;
