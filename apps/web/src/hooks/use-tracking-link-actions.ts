"use client";

import { useState } from "react";
import {
  SOFT_DELETE_RECOVERY_DAYS,
  type TrackingLinkItem,
} from "@haihire/shared";
import { useAuth } from "@/context/auth-context";
import {
  useMyOrg,
  useUpdateTrackingLinkMutation,
  useDeleteTrackingLinkMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";

/**
 * Shared controller hook for tracking-link CRUD UI state (create/edit modals,
 * toggle status, soft-delete) and org slug resolution across sourcing pages.
 */
export function useTrackingLinkActions() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { data: myOrg } = useMyOrg();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<TrackingLinkItem | null>(null);

  const updateLinkMutation = useUpdateTrackingLinkMutation();
  const deleteLinkMutation = useDeleteTrackingLinkMutation();

  const orgSlug =
    myOrg?.slug || user?.organization?.slug || user?.organizationId || "demo";

  const handleToggleStatus = async (id: string, currentActive: boolean) => {
    try {
      await updateLinkMutation.mutateAsync({
        id,
        data: { isActive: !currentActive },
      });
      toast.success(
        t(
          currentActive
            ? "sourcing.links.pauseSuccess"
            : "sourcing.links.activateSuccess",
        ),
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleDeleteLink = async (id: string) => {
    try {
      await deleteLinkMutation.mutateAsync(id);
      toast.success(
        t("sourcing.links.deleteSuccess", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        }),
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
      throw err;
    }
  };

  return {
    orgSlug,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingLink,
    setEditingLink,
    handleToggleStatus,
    handleDeleteLink,
  };
}
