import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import {
  AI_SCORING_CRITERION_DEFAULT_MAX_SCORE,
  AI_SCORING_CRITERION_DESC_MAX_LENGTH,
  AI_SCORING_CRITERION_TITLE_MAX_LENGTH,
  MAX_JOB_SCORING_CRITERIA,
  MAX_SCREENING_FILE_QUESTIONS,
  MAX_SCREENING_QUESTIONS,
} from "@haihire/shared";
import type {
  ApplicationFormFieldMode,
  ExperienceLevel,
  Job,
  JobType,
  SalaryPeriod,
  WorkplaceType,
} from "@/types";
import type { ScoringCriterion, ScreeningQuestion } from "../types";
import {
  buildJobWizardSnapshot,
  buildUniqueCriterionKey,
  generateCriterionId,
  generateQuestionId,
  hasJobSalaryConfig,
  isWizardSnapshotDirty,
  normalizeScreeningQuestionPayload,
  type JobWizardSnapshot,
} from "./job-wizard-state.helpers";

export function useJobWizardFormState(initialJob?: Job | null) {
  const [initialSnapshot, setInitialSnapshot] = useState<JobWizardSnapshot>(
    () => buildJobWizardSnapshot(initialJob),
  );

  // STEP 1: Job Details State
  const [jobTitle, setJobTitle] = useState(initialSnapshot.jobTitle);
  const [department, setDepartment] = useState(initialSnapshot.department);
  const [location, setLocation] = useState(initialSnapshot.location);
  const [postalCode, setPostalCode] = useState(initialSnapshot.postalCode);
  const [employmentType, setEmploymentType] = useState<JobType | "">(
    initialSnapshot.employmentType,
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel | "">(
    initialSnapshot.experienceLevel,
  );
  const [workplace, setWorkplace] = useState<WorkplaceType | "">(
    initialSnapshot.workplace,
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
    initialSnapshot.applicationDeadline,
  );
  const [startDate, setStartDate] = useState(initialSnapshot.startDate);
  const [openings, setOpenings] = useState(initialSnapshot.openings);

  // Compensation state
  const [compensationOpen, setCompensationOpen] = useState(() =>
    hasJobSalaryConfig(initialJob),
  );
  const [payNegotiable, setPayNegotiable] = useState(
    initialSnapshot.payNegotiable,
  );
  const [minSalary, setMinSalary] = useState(initialSnapshot.minSalary);
  const [maxSalary, setMaxSalary] = useState(initialSnapshot.maxSalary);
  const [currency, setCurrency] = useState<string | null>(
    initialSnapshot.currency,
  );
  const [salaryPer, setSalaryPer] = useState<SalaryPeriod | null>(
    initialSnapshot.salaryPer,
  );

  // Description
  const [description, setDescription] = useState(initialSnapshot.description);
  const [formError, setFormError] = useState<string | null>(null);

  // STEP 2: Application Form State
  const [phoneSetting, setPhoneSetting] = useState<ApplicationFormFieldMode>(
    initialSnapshot.phoneSetting,
  );
  const [resumeSetting, setResumeSetting] = useState<ApplicationFormFieldMode>(
    initialSnapshot.resumeSetting,
  );
  const [coverLetterSetting, setCoverLetterSetting] =
    useState<ApplicationFormFieldMode>(initialSnapshot.coverLetterSetting);
  const [screeningQuestions, setScreeningQuestions] = useState<
    ScreeningQuestion[]
  >(initialSnapshot.screeningQuestions);

  // STEP 3: Candidate Scoring State
  const [criteria, setCriteria] = useState<ScoringCriterion[]>(
    initialSnapshot.criteria,
  );
  const [autoScoreApplicants, setAutoScoreApplicants] = useState(
    initialSnapshot.autoScoreApplicants,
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
  >(initialSnapshot.publishMode);

  const syncedJobIdRef = useRef<string | null>(initialJob?.id ?? null);

  const applySnapshot = useCallback(
    (snapshot: JobWizardSnapshot, jobForAccordions?: Job | null) => {
      setInitialSnapshot(snapshot);
      setJobTitle(snapshot.jobTitle);
      setDepartment(snapshot.department);
      setLocation(snapshot.location);
      setPostalCode(snapshot.postalCode);
      setEmploymentType(snapshot.employmentType);
      setExperienceLevel(snapshot.experienceLevel);
      setWorkplace(snapshot.workplace);
      setApplicationDeadline(snapshot.applicationDeadline);
      setStartDate(snapshot.startDate);
      setOpenings(snapshot.openings);
      setPayNegotiable(snapshot.payNegotiable);
      setMinSalary(snapshot.minSalary);
      setMaxSalary(snapshot.maxSalary);
      setCurrency(snapshot.currency);
      setSalaryPer(snapshot.salaryPer);
      setDescription(snapshot.description);
      setPhoneSetting(snapshot.phoneSetting);
      setResumeSetting(snapshot.resumeSetting);
      setCoverLetterSetting(snapshot.coverLetterSetting);
      setScreeningQuestions(snapshot.screeningQuestions);
      setCriteria(snapshot.criteria);
      setAutoScoreApplicants(snapshot.autoScoreApplicants);
      setPublishMode(snapshot.publishMode);

      if (jobForAccordions) {
        setScheduleOpen(
          Boolean(
            jobForAccordions.applicationDeadline ||
            jobForAccordions.startDate ||
            (jobForAccordions.openings && jobForAccordions.openings > 1),
          ),
        );
        setCompensationOpen(hasJobSalaryConfig(jobForAccordions));
      } else {
        setScheduleOpen(false);
        setCompensationOpen(false);
      }
    },
    [],
  );

  const hydrateFromJob = useCallback(
    (job: Job) => {
      syncedJobIdRef.current = job.id;
      applySnapshot(buildJobWizardSnapshot(job), job);
    },
    [applySnapshot],
  );

  const currentSnapshot = useMemo<JobWizardSnapshot>(
    () => ({
      jobTitle,
      department,
      location,
      postalCode,
      employmentType,
      experienceLevel,
      workplace,
      applicationDeadline,
      startDate,
      openings,
      payNegotiable,
      minSalary,
      maxSalary,
      currency,
      salaryPer,
      description,
      phoneSetting,
      resumeSetting,
      coverLetterSetting,
      screeningQuestions,
      criteria,
      autoScoreApplicants,
      publishMode,
    }),
    [
      jobTitle,
      department,
      location,
      postalCode,
      employmentType,
      experienceLevel,
      workplace,
      applicationDeadline,
      startDate,
      openings,
      payNegotiable,
      minSalary,
      maxSalary,
      currency,
      salaryPer,
      description,
      phoneSetting,
      resumeSetting,
      coverLetterSetting,
      screeningQuestions,
      criteria,
      autoScoreApplicants,
      publishMode,
    ],
  );

  const isDirty = useMemo(
    () =>
      isWizardSnapshotDirty(
        currentSnapshot,
        initialSnapshot,
        Boolean(initialJob),
      ),
    [currentSnapshot, initialSnapshot, initialJob],
  );

  // Sync on job switch or server refetch only while untouched (!isDirty)
  useEffect(() => {
    if (!initialJob) return;
    if (initialJob.id !== syncedJobIdRef.current) {
      hydrateFromJob(initialJob);
      return;
    }
    if (!isDirty) {
      const serverSnapshot = buildJobWizardSnapshot(initialJob);
      if (isWizardSnapshotDirty(serverSnapshot, initialSnapshot, true)) {
        hydrateFromJob(initialJob);
      }
    }
  }, [initialJob, isDirty, initialSnapshot, hydrateFromJob]);

  const handleAddScreeningQuestion = (
    question: Omit<ScreeningQuestion, "id">,
  ) => {
    const normalized = normalizeScreeningQuestionPayload(question);
    if (!normalized) return;
    setScreeningQuestions((prev) => {
      if (prev.length >= MAX_SCREENING_QUESTIONS) return prev;
      if (
        normalized.type === "file_upload" &&
        prev.filter((q) => q.type === "file_upload").length >=
          MAX_SCREENING_FILE_QUESTIONS
      ) {
        return prev;
      }
      return [...prev, { id: generateQuestionId(), ...normalized }];
    });
  };

  const handleUpdateScreeningQuestion = (
    id: string,
    patch: Omit<ScreeningQuestion, "id">,
  ) => {
    const normalized = normalizeScreeningQuestionPayload(patch);
    if (!normalized) return;
    setScreeningQuestions((prev) => {
      const existing = prev.find((q) => q.id === id);
      const isAlreadyFileUpload = existing?.type === "file_upload";
      const currentFileCount = prev.filter(
        (q) => q.type === "file_upload",
      ).length;
      if (
        normalized.type === "file_upload" &&
        !isAlreadyFileUpload &&
        currentFileCount >= MAX_SCREENING_FILE_QUESTIONS
      ) {
        return prev;
      }
      return prev.map((q) => (q.id === id ? { id, ...normalized } : q));
    });
  };

  const handleBulkAddScreeningQuestions = (
    items: Array<Omit<ScreeningQuestion, "id">>,
  ) => {
    const valid = items
      .map((item) => normalizeScreeningQuestionPayload(item))
      .filter((item): item is Omit<ScreeningQuestion, "id"> => item !== null)
      .map((item) => ({ id: generateQuestionId(), ...item }));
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

  const handleAddCriterion = (defaultDescription = "") => {
    const trimmedTitle = newCriterionTitle
      .trim()
      .slice(0, AI_SCORING_CRITERION_TITLE_MAX_LENGTH);
    if (!trimmedTitle) return;
    setCriteria((prev) => {
      if (prev.length >= MAX_JOB_SCORING_CRITERIA) return prev;
      const newCrit: ScoringCriterion = {
        id: generateCriterionId(),
        title: trimmedTitle,
        category: newCriterionCategory,
        description:
          newCriterionDesc
            .trim()
            .slice(0, AI_SCORING_CRITERION_DESC_MAX_LENGTH) ||
          defaultDescription,
        weight: 50,
        maxScore: AI_SCORING_CRITERION_DEFAULT_MAX_SCORE,
        key: buildUniqueCriterionKey(
          trimmedTitle,
          prev.map((c) => c.key),
        ),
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

  const resetForm = useCallback(() => {
    syncedJobIdRef.current = null;
    applySnapshot(buildJobWizardSnapshot(null), null);
    setFormError(null);
    setIsAddingCriterion(false);
    setNewCriterionTitle("");
    setNewCriterionDesc("");
    setNewCriterionCategory("Custom");
  }, [applySnapshot]);

  return {
    isDirty,
    syncFromSavedJob: hydrateFromJob,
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
