"use client";

import { AlertCircle, ArrowLeft, ArrowRight } from "lucide-react";
import type { CandidateImportFieldKey } from "@haihire/shared";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared/custom-select";
import { useI18n } from "@/i18n";

export interface ImportStepMapColumnsProps {
  headers: string[];
  sampleRows: string[][];
  columnMapping: Record<number, CandidateImportFieldKey>;
  onChangeMapping: (colIndex: number, target: CandidateImportFieldKey) => void;
  hasSelectedJob: boolean;
  isPreviewLoading: boolean;
  onBack: () => void;
  onContinue: () => void;
}

export function ImportStepMapColumns({
  headers,
  sampleRows,
  columnMapping,
  onChangeMapping,
  hasSelectedJob,
  isPreviewLoading,
  onBack,
  onContinue,
}: ImportStepMapColumnsProps) {
  const { t } = useI18n();

  const fieldOptions: CustomSelectOption<CandidateImportFieldKey>[] = [
    { value: "ignore", label: t("candidates.import.map.ignoreOption") },
    { value: "email", label: t("candidates.email") },
    { value: "fullName", label: t("candidates.import.map.fullNameOption") },
    { value: "firstName", label: t("candidates.firstName") },
    { value: "lastName", label: t("candidates.lastName") },
    { value: "displayName", label: t("candidates.displayName") },
    { value: "phone", label: t("candidates.phone") },
    { value: "gender", label: t("candidates.gender") },
    { value: "dateOfBirth", label: t("candidates.dateOfBirth") },
    { value: "notes", label: t("candidates.notes") },
    ...(hasSelectedJob
      ? [
          {
            value: "sourceChannel" as const,
            label: t("candidates.import.map.sourceOption"),
          },
        ]
      : []),
  ];

  const mappedTargets = Object.values(columnMapping).filter(
    (v) => v && v !== "ignore",
  );
  const targetCounts = new Map<CandidateImportFieldKey, number>();
  for (const target of mappedTargets) {
    targetCounts.set(target, (targetCounts.get(target) ?? 0) + 1);
  }
  const hasDuplicateTargets = Array.from(targetCounts.values()).some(
    (count) => count > 1,
  );
  const hasEmail = (targetCounts.get("email") ?? 0) >= 1;
  const hasFullName = (targetCounts.get("fullName") ?? 0) >= 1;
  const hasSplitName =
    (targetCounts.get("firstName") ?? 0) >= 1 &&
    (targetCounts.get("lastName") ?? 0) >= 1;
  const isMappingValid =
    hasEmail && (hasFullName || hasSplitName) && !hasDuplicateTargets;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("candidates.import.map.title")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("candidates.import.map.subtitle")}
          </p>
        </div>

        {!isMappingValid && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <AlertCircle
              className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              {hasDuplicateTargets
                ? t("candidates.import.map.duplicateMappingHint")
                : t("candidates.import.map.requirementHint")}
            </span>
          </div>
        )}

        <Table containerClassName="overflow-x-auto rounded-lg border border-border">
          <TableHeader>
            <TableRow>
              <TableHead className="px-3.5 py-2.5">
                {t("candidates.import.map.csvColumn")}
              </TableHead>
              <TableHead className="px-3.5 py-2.5">
                {t("candidates.import.map.sampleValues")}
              </TableHead>
              <TableHead className="px-3.5 py-2.5 w-60">
                {t("candidates.import.map.mapToField")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="bg-card">
            {headers.map((header, colIndex) => {
              const samples = sampleRows
                .map((r) => r[colIndex]?.trim())
                .filter((v): v is string => Boolean(v))
                .slice(0, 3);
              const selectedTarget = columnMapping[colIndex] ?? "ignore";

              return (
                <TableRow
                  key={`${header}-${colIndex}`}
                  className="align-middle hover:bg-transparent"
                >
                  <TableCell className="px-3.5 py-2.5 font-semibold text-foreground whitespace-nowrap">
                    {header}
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 text-muted-foreground max-w-md truncate">
                    {samples.length > 0 ? samples.join(" · ") : "—"}
                  </TableCell>
                  <TableCell className="px-3.5 py-2">
                    <CustomSelect
                      id={`csv-map-col-${colIndex}`}
                      aria-label={`${header} ${t("candidates.import.map.mapToField")}`}
                      value={selectedTarget}
                      disabled={isPreviewLoading}
                      onChange={(val) =>
                        onChangeMapping(
                          colIndex,
                          val as CandidateImportFieldKey,
                        )
                      }
                      options={fieldOptions}
                      className="w-full"
                      triggerClassName="h-8 text-xs font-normal"
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={isPreviewLoading}
          onClick={onBack}
          className="h-9 px-4 text-xs font-medium gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("common.back")}</span>
        </Button>

        <Button
          type="button"
          data-testid="import-validate-btn"
          disabled={!isMappingValid || isPreviewLoading}
          onClick={onContinue}
          className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          <span>{t("candidates.import.map.previewAction")}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
