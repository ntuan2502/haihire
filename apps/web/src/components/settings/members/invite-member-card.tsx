"use client";

import { SettingsCard } from "@/components/settings/settings-card";
import {
  AppButton,
  FieldError,
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared";
import { useState, type FormEvent } from "react";
import { EMAIL_MAX_LENGTH, isValidEmail, Role } from "@haihire/shared";
import { Input } from "@/components/ui/input";
import { UserPlus, X, Send } from "lucide-react";
import { useI18n } from "@/i18n";
import { getOrgRoleLabel, getOrgRoleOptions } from "@/lib/roles";
import { useCreateInviteLinkMutation } from "@/hooks/use-queries";
import { useFormErrors } from "@/hooks/use-form-errors";

interface InviteMemberCardProps {
  canEdit: boolean;
  roleOptions?: CustomSelectOption<Role>[];
  getRoleLabel?: (role: string) => string;
  onInviteSuccess: (msg: string) => void;
  onInviteError: (msg: string) => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

export function InviteMemberCard({
  canEdit,
  roleOptions,
  getRoleLabel,
  onInviteSuccess,
  onInviteError,
  isOpen,
  onOpenChange,
  hideTrigger = false,
}: InviteMemberCardProps) {
  const { t } = useI18n();
  const createInviteMutation = useCreateInviteLinkMutation();
  const [internalOpen, setInternalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>(Role.MEMBER);
  const [isInviting, setIsInviting] = useState(false);
  const {
    fieldErrors,
    setFieldError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<"email">({
    order: ["email"],
    idMap: { email: "invite-member-email" },
  });
  const emailError = fieldErrors.email;
  const setEmailError = (msg: string | undefined) => {
    if (msg) setFieldError("email", msg);
    else clearFieldError("email");
  };

  const resolvedOpen = isOpen ?? internalOpen;
  const setInviteOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  const handleClose = () => {
    if (isInviting) return;
    setInviteEmail("");
    setInviteRole(Role.MEMBER);
    clearAllErrors();
    setInviteOpen(false);
  };

  if (!canEdit) return null;

  const resolvedRoleOptions = roleOptions ?? getOrgRoleOptions(t);
  const resolveRoleLabel = (role: string) =>
    getRoleLabel ? getRoleLabel(role) : getOrgRoleLabel(role, t);

  const handleSendInvite = async (e: FormEvent) => {
    e.preventDefault();

    const trimmedEmail = inviteEmail.trim();
    if (!trimmedEmail) {
      applyValidationErrors({ email: t("members.inviteEmailRequired") });
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      applyValidationErrors({ email: t("validation.emailInvalid") });
      return;
    }

    clearAllErrors();
    setIsInviting(true);
    try {
      await createInviteMutation.mutateAsync({
        email: trimmedEmail,
        role: inviteRole,
        expiresIn: "7 days",
        maxUses: "1",
      });
      onInviteSuccess(
        t("members.inviteSentSuccess", {
          email: trimmedEmail,
          role: resolveRoleLabel(inviteRole),
        }),
      );
      setInviteEmail("");
    } catch (err) {
      const { hasFieldErrors, message } = applyApiError(err, {
        fieldMap: { email: "email" },
        setFormErrorOnUnmapped: false,
        t,
      });
      if (!hasFieldErrors && message) {
        onInviteError(message);
      }
    } finally {
      setIsInviting(false);
    }
  };

  if (!resolvedOpen) {
    if (hideTrigger) {
      return null;
    }
    return (
      <div className="flex justify-end">
        <AppButton
          type="button"
          onClick={() => setInviteOpen(true)}
          icon={UserPlus}
        >
          {t("members.inviteMemberTitle")}
        </AppButton>
      </div>
    );
  }

  return (
    <SettingsCard className="space-y-4 animate-in fade-in zoom-in-95 duration-150">
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-border">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-foreground truncate">
            {t("members.inviteMemberTitle")}
          </h2>
        </div>
        <AppButton
          variant="ghost"
          size="icon-sm"
          type="button"
          icon={X}
          disabled={isInviting}
          onClick={handleClose}
          aria-label={t("common.close")}
        />
      </div>

      <form
        onSubmit={handleSendInvite}
        noValidate
        className="flex flex-col lg:flex-row items-stretch lg:items-start gap-2.5"
      >
        <div className="flex-1 min-w-0">
          <Input
            id="invite-member-email"
            type="email"
            maxLength={EMAIL_MAX_LENGTH}
            aria-label={t("members.inviteEmailLabel")}
            aria-invalid={Boolean(emailError) || undefined}
            aria-describedby={
              emailError ? "invite-member-email-error" : undefined
            }
            placeholder={t("members.inviteEmailPlaceholder")}
            value={inviteEmail}
            onChange={(e) => {
              setInviteEmail(e.target.value);
              if (emailError) setEmailError(undefined);
            }}
            onBlur={() => {
              const trimmed = inviteEmail.trim();
              if (trimmed && !isValidEmail(trimmed)) {
                setEmailError(t("validation.emailInvalid"));
              }
            }}
            required
          />
          <FieldError id="invite-member-email-error" message={emailError} />
        </div>

        <div className="shrink-0">
          <CustomSelect
            id="invite-member-role"
            aria-label={t("members.roleLabel")}
            value={inviteRole}
            onChange={(val) => setInviteRole(val)}
            options={resolvedRoleOptions}
            className="w-full lg:w-48"
            triggerClassName="font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <AppButton
            type="button"
            variant="outline"
            disabled={isInviting}
            onClick={handleClose}
          >
            {t("common.cancel")}
          </AppButton>
          <AppButton
            type="submit"
            icon={Send}
            pending={isInviting}
            disabled={isInviting || !inviteEmail.trim()}
            className="shrink-0"
          >
            {isInviting ? t("members.sendingInvite") : t("members.sendInvite")}
          </AppButton>
        </div>
      </form>
    </SettingsCard>
  );
}
