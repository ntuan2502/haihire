"use client";

import { SettingsButton } from "@/components/settings/settings-button";
import { SettingsCard } from "@/components/settings/settings-card";
import { useState, type FormEvent } from "react";
import { isValidEmail, Role } from "@haihire/shared";
import { Input } from "@/components/ui/input";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import {
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared/custom-select";
import { UserPlus, X, Send } from "lucide-react";
import { useI18n } from "@/i18n";
import { getOrgRoleLabel, getOrgRoleOptions } from "@/lib/roles";
import { useCreateInviteLinkMutation } from "@/hooks/use-queries";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";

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
  const [emailError, setEmailError] = useState<string | undefined>(undefined);

  const resolvedOpen = isOpen ?? internalOpen;
  const setInviteOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  if (!canEdit) return null;

  const resolvedRoleOptions = roleOptions ?? getOrgRoleOptions(t);
  const resolveRoleLabel = (role: string) =>
    getRoleLabel ? getRoleLabel(role) : getOrgRoleLabel(role, t);

  const handleSendInvite = async (e: FormEvent) => {
    e.preventDefault();

    const trimmedEmail = inviteEmail.trim();
    if (!trimmedEmail) {
      const msg = t("members.inviteEmailRequired");
      setEmailError(msg);
      focusFirstInvalidField(
        ["email"],
        { email: msg },
        { email: "invite-member-email" },
      );
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      const msg = t("validation.emailInvalid");
      setEmailError(msg);
      focusFirstInvalidField(
        ["email"],
        { email: msg },
        { email: "invite-member-email" },
      );
      return;
    }

    setEmailError(undefined);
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
      const apiFieldErrors = mapApiFieldErrors<"email">(err, {
        fieldMap: { email: "email" },
        t,
      });
      if (apiFieldErrors.email) {
        setEmailError(apiFieldErrors.email);
        focusFirstInvalidField(["email"], apiFieldErrors, {
          email: "invite-member-email",
        });
      } else {
        onInviteError(getApiErrorMessage(err, t));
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
      <div>
        <SettingsButton
          type="button"
          onClick={() => setInviteOpen(true)}
          icon={UserPlus}
        >
          {t("members.inviteMemberTitle")}
        </SettingsButton>
      </div>
    );
  }

  return (
    <SettingsCard className="space-y-4 animate-in fade-in zoom-in-95 duration-150">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-foreground" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-foreground">
            {t("members.inviteMemberTitle")}
          </h3>
        </div>
        <SettingsButton
          variant="ghost"
          size="icon-sm"
          type="button"
          onClick={() => setInviteOpen(false)}
          aria-label={t("common.close")}
        >
          <X className="h-4 w-4" />
        </SettingsButton>
      </div>

      <form
        onSubmit={handleSendInvite}
        noValidate
        className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2.5"
      >
        <div className="flex-1 min-w-0">
          <Input
            id="invite-member-email"
            type="email"
            aria-label={t("members.inviteEmailPlaceholder")}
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
            className="text-xs"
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
            className="w-full sm:w-48"
            triggerClassName="text-xs font-medium"
          />
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <SettingsButton
            type="button"
            variant="outline"
            disabled={isInviting}
            onClick={() => setInviteOpen(false)}
            className="h-9"
          >
            {t("common.cancel")}
          </SettingsButton>
          <SettingsButton
            type="submit"
            icon={Send}
            pending={isInviting}
            disabled={isInviting || !inviteEmail.trim()}
            className="h-9 shrink-0"
          >
            {isInviting ? t("members.sendingInvite") : t("members.sendInvite")}
          </SettingsButton>
        </div>
      </form>
    </SettingsCard>
  );
}
