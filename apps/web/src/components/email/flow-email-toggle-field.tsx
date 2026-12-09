"use client";

import { useId } from "react";
import { Mail } from "lucide-react";
import { cn } from "cn";
import { ToggleSwitch } from "@/components/shared";
import type { EmailTemplate } from "@/lib/email-templates";
import { FlowTemplateSelect } from "./flow-template-selector";

export interface FlowEmailToggleFieldProps {
  hasEmail: boolean;
  checkboxId?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  sendLabel: string;
  noEmailHint: string;
  canSelectTemplate: boolean;
  templateSelectId: string;
  templateLabel: string;
  templateValue: string;
  onTemplateChange: (templateId: string) => void;
  activeTemplates: EmailTemplate[];
  disabled?: boolean;
  accent?: "primary" | "emerald" | "destructive";
  extraContent?: React.ReactNode;
}

export function FlowEmailToggleField({
  hasEmail,
  checkboxId: explicitCheckboxId,
  checked,
  onCheckedChange,
  sendLabel,
  noEmailHint,
  canSelectTemplate,
  templateSelectId,
  templateLabel,
  templateValue,
  onTemplateChange,
  activeTemplates,
  disabled = false,
  accent = "primary",
  extraContent,
}: FlowEmailToggleFieldProps) {
  const generatedCheckboxId = useId();
  const checkboxId = explicitCheckboxId ?? generatedCheckboxId;

  return (
    <div className="rounded-xl border border-border bg-muted/30 p-3.5 transition-colors">
      {hasEmail ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={checkboxId}
              className={cn(
                "flex items-center gap-2.5 min-w-0 flex-1 select-none",
                disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors",
                  checked
                    ? "bg-background border-border text-foreground shadow-xs"
                    : "bg-background/60 border-border/70 text-muted-foreground",
                )}
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 text-xs font-medium text-foreground leading-snug break-words [overflow-wrap:anywhere]">
                {sendLabel}
              </span>
            </label>

            <ToggleSwitch
              id={checkboxId}
              checked={checked}
              onCheckedChange={onCheckedChange}
              disabled={disabled}
              className={cn(
                "shrink-0",
                checked &&
                  accent === "emerald" &&
                  "bg-emerald-600 focus-visible:ring-emerald-500/50",
                checked &&
                  accent === "destructive" &&
                  "bg-destructive focus-visible:ring-destructive/40",
              )}
            />
          </div>

          {checked && canSelectTemplate && (
            <div className="mt-3 pt-3 border-t border-border/60">
              <FlowTemplateSelect
                selectId={templateSelectId}
                label={templateLabel}
                value={templateValue}
                onChange={onTemplateChange}
                activeTemplates={activeTemplates}
                disabled={disabled}
                className="mt-0"
              />
            </div>
          )}

          {extraContent}
        </>
      ) : (
        <p className="text-xs text-muted-foreground flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground">
            <Mail className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 leading-snug break-words [overflow-wrap:anywhere]">
            {noEmailHint}
          </span>
        </p>
      )}
    </div>
  );
}
