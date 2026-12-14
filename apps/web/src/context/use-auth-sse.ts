"use client";

import { useEffect, type MutableRefObject } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { isAppEventType, type AppEvent } from "@haihire/shared";
import { toast } from "@/lib/toast";
import { getApiBaseUrl, refreshAuthSession } from "@/lib/api";
import { clearTenantQueries, queryKeys } from "@/hooks/use-queries";
import { createRealtimeInvalidator } from "@/lib/realtime-sync";
import { getOrgRoleLabel } from "@/lib/roles";
import type { I18nContextType } from "@/i18n/context";
import type { User } from "@/types";

const PROACTIVE_SSE_REFRESH_MS = 13 * 60 * 1000;
const ERROR_REFRESH_DEBOUNCE_MS = 2000;
const RECONNECT_CATCHUP_DEBOUNCE_MS = 300;

interface UseAuthSseOptions {
  currentUserId?: string;
  queryClient: QueryClient | null;
  refreshUser: () => Promise<User | null>;
  userRef: MutableRefObject<User | null>;
  tRef: MutableRefObject<I18nContextType["t"]>;
}

export function useAuthSse({
  currentUserId,
  queryClient,
  refreshUser,
  userRef,
  tRef,
}: UseAuthSseOptions) {
  useEffect(() => {
    if (!currentUserId || typeof EventSource === "undefined") return;

    let disposed = false;
    let eventSource: EventSource | null = null;
    let errorRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    let catchupTimer: ReturnType<typeof setTimeout> | null = null;
    let hasOpenedBefore = false;
    let needsReconnectCatchup = false;

    const invalidator = queryClient
      ? createRealtimeInvalidator(queryClient)
      : null;
    const sseBaseUrl = getApiBaseUrl();

    const scheduleReconnectCatchup = () => {
      if (disposed || !queryClient || catchupTimer) return;
      catchupTimer = setTimeout(() => {
        catchupTimer = null;
        if (!disposed) {
          void queryClient.invalidateQueries();
        }
      }, RECONNECT_CATCHUP_DEBOUNCE_MS);
    };

    const handleMessage = (e: MessageEvent) => {
      try {
        const parsed: unknown = JSON.parse(e.data);
        if (
          !parsed ||
          typeof parsed !== "object" ||
          !("type" in parsed) ||
          typeof parsed.type !== "string"
        ) {
          return;
        }

        if (!isAppEventType(parsed.type)) {
          return;
        }

        const data = parsed as AppEvent;
        if (data.type === "CONNECTED") {
          hasOpenedBefore = true;
          if (needsReconnectCatchup) {
            needsReconnectCatchup = false;
            scheduleReconnectCatchup();
          }
          return;
        }

        if (
          data.type === "MEMBER_REMOVED" &&
          data.targetUserId === currentUserId
        ) {
          invalidator?.cancel();
        } else {
          invalidator?.scheduleForEvent(data.type);
        }

        const activeUser = userRef.current;

        if (data.type === "MEMBER_ROLE_UPDATED") {
          if (data.targetUserId === currentUserId) {
            const previousRole = activeUser?.role;
            const nextRole = data.role;
            if (nextRole && nextRole !== previousRole) {
              toast.warning(
                tRef.current("auth.sseRoleChanged", {
                  role: getOrgRoleLabel(nextRole, tRef.current),
                }),
                { toastId: `sse-role-changed-${nextRole}` },
              );
            }
            void refreshUser().finally(() => {
              if (!queryClient) return;
              void queryClient.invalidateQueries({
                queryKey: ["auth", "me", "permissions"],
              });
              void queryClient.invalidateQueries({
                queryKey: ["organization", "roles", "permissions"],
              });
              void queryClient.invalidateQueries({
                queryKey: ["organization", "my"],
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.myOrgs(),
              });
              for (const key of [
                ["applications"],
                ["interviews"],
                ["candidates"],
                ["jobs"],
                ["notifications"],
              ] as const) {
                void queryClient.resetQueries({
                  queryKey: [...key],
                  type: "active",
                });
                queryClient.removeQueries({
                  queryKey: [...key],
                  type: "inactive",
                });
              }
            });
          }
        } else if (data.type === "MEMBER_REMOVED") {
          if (data.targetUserId === currentUserId) {
            invalidator?.cancel();
            toast.warning(tRef.current("auth.sseOrgRemoved"), {
              toastId: "sse-org-removed",
            });
            clearTenantQueries(queryClient);
            void refreshUser().finally(() => {
              if (!queryClient) return;
              clearTenantQueries(queryClient);
              void queryClient.invalidateQueries({
                queryKey: queryKeys.myOrgs(),
              });
              if (userRef.current?.organizationId) {
                void queryClient.invalidateQueries({
                  queryKey: ["organization", "my"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["auth", "me", "permissions"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["organization", "roles", "permissions"],
                });
              }
            });
          }
        } else if (data.type === "PERMISSIONS_CHANGED") {
          if (
            activeUser &&
            !activeUser.isOwner &&
            activeUser.role !== "ADMIN" &&
            (!data.role || data.role === activeUser.role || data.role === "ALL")
          ) {
            toast.info(tRef.current("auth.ssePermissionsChanged"), {
              toastId: "sse-permissions-changed",
            });
            if (queryClient) {
              for (const key of [
                ["applications"],
                ["interviews"],
                ["candidates"],
                ["jobs"],
                ["notifications"],
              ] as const) {
                void queryClient.resetQueries({
                  queryKey: [...key],
                  type: "active",
                });
                queryClient.removeQueries({
                  queryKey: [...key],
                  type: "inactive",
                });
              }
            }
          }
        } else if (data.type === "ORG_UPDATED") {
          const isSameOrgAlreadyActive = Boolean(
            data.targetUserId === currentUserId &&
            data.organizationId &&
            activeUser?.organizationId === data.organizationId,
          );
          const isOtherOrgMetadataUpdate = Boolean(
            !data.targetUserId &&
            data.organizationId &&
            activeUser?.organizationId &&
            data.organizationId !== activeUser.organizationId,
          );
          if (
            (!data.targetUserId || data.targetUserId === currentUserId) &&
            !isSameOrgAlreadyActive &&
            !isOtherOrgMetadataUpdate
          ) {
            void refreshUser();
          }
        } else if (data.type === "USER_PREFERENCES_CHANGED") {
          if (data.targetUserId === currentUserId) {
            void refreshUser();
          }
        }
      } catch (err) {
        console.error("[SSE Auth] Failed to parse message:", err);
      }
    };

    const connect = () => {
      if (disposed) return;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      const source = new EventSource(`${sseBaseUrl}/events/sse`, {
        withCredentials: true,
      });
      source.onopen = () => {
        if (errorRefreshTimer) {
          clearTimeout(errorRefreshTimer);
          errorRefreshTimer = null;
        }
        hasOpenedBefore = true;
        if (needsReconnectCatchup) {
          needsReconnectCatchup = false;
          scheduleReconnectCatchup();
        }
      };
      source.onmessage = handleMessage;
      source.onerror = (err) => {
        console.warn("[SSE Auth] Connection dropped or reconnecting...", err);
        if (hasOpenedBefore) {
          needsReconnectCatchup = true;
        }
        if (
          disposed ||
          errorRefreshTimer ||
          (typeof navigator !== "undefined" && navigator.onLine === false)
        ) {
          return;
        }
        errorRefreshTimer = setTimeout(() => {
          errorRefreshTimer = null;
          if (!disposed) {
            void refreshAuthSession().catch(() => {});
          }
        }, ERROR_REFRESH_DEBOUNCE_MS);
      };
      eventSource = source;
    };

    connect();

    const handleAuthRefreshed = () => {
      if (!disposed) {
        if (hasOpenedBefore) {
          needsReconnectCatchup = true;
        }
        connect();
      }
    };

    const handleAuthExpired = () => {
      disposed = true;
      invalidator?.cancel();
      if (errorRefreshTimer) {
        clearTimeout(errorRefreshTimer);
        errorRefreshTimer = null;
      }
      if (catchupTimer) {
        clearTimeout(catchupTimer);
        catchupTimer = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    let lastWakeupRefreshAt = 0;
    const throttledWakeupRefresh = () => {
      const now = Date.now();
      if (now - lastWakeupRefreshAt < 5000) return;
      lastWakeupRefreshAt = now;
      void refreshUser();
    };

    const handleFocus = () => {
      throttledWakeupRefresh();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        throttledWakeupRefresh();
      }
    };

    const proactiveRefreshInterval = setInterval(() => {
      if (!disposed) {
        void refreshAuthSession().catch(() => {});
      }
    }, PROACTIVE_SSE_REFRESH_MS);

    window.addEventListener("haihire:auth-refreshed", handleAuthRefreshed);
    window.addEventListener("haihire:auth-expired", handleAuthExpired);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      invalidator?.cancel();
      if (errorRefreshTimer) {
        clearTimeout(errorRefreshTimer);
      }
      if (catchupTimer) {
        clearTimeout(catchupTimer);
      }
      clearInterval(proactiveRefreshInterval);
      eventSource?.close();
      window.removeEventListener("haihire:auth-refreshed", handleAuthRefreshed);
      window.removeEventListener("haihire:auth-expired", handleAuthExpired);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUserId, queryClient, refreshUser, userRef, tRef]);
}
