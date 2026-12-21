"use client";

import type { PreviewDeviceType } from "@/components/shared/device-preview-frame";
import { useIsBelowLg } from "./use-below-lg";
import { useIsMobile } from "./use-mobile";

export const PREVIEW_DEVICE_ORDER: readonly PreviewDeviceType[] = [
  "desktop",
  "tablet",
  "mobile",
] as const;

export function getAllowedPreviewDevices(
  maxDevice: PreviewDeviceType,
): readonly PreviewDeviceType[] {
  if (maxDevice === "mobile") return ["mobile"];
  if (maxDevice === "tablet") return ["tablet", "mobile"];
  return PREVIEW_DEVICE_ORDER;
}

export function clampPreviewDevice(
  requested: PreviewDeviceType,
  maxDevice: PreviewDeviceType,
): PreviewDeviceType {
  if (maxDevice === "mobile") return "mobile";
  if (maxDevice === "tablet" && requested === "desktop") return "tablet";
  return requested;
}

export interface PreviewDeviceCapability {
  maxDevice: PreviewDeviceType;
  allowedDevices: readonly PreviewDeviceType[];
  effectiveDevice: PreviewDeviceType;
  frameDevice: PreviewDeviceType;
  canSwitchDevice: boolean;
}

/**
 * Restricts device-preview options so viewports can only preview their own tier
 * or smaller (desktop -> all, tablet -> tablet/mobile, mobile -> mobile only),
 * and renders the host viewport's own tier natively without a nested bezel.
 */
export function usePreviewDeviceCapability(
  requestedDevice: PreviewDeviceType,
): PreviewDeviceCapability {
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();

  const maxDevice: PreviewDeviceType = isMobile
    ? "mobile"
    : isBelowLg
      ? "tablet"
      : "desktop";
  const allowedDevices = getAllowedPreviewDevices(maxDevice);
  const effectiveDevice = clampPreviewDevice(requestedDevice, maxDevice);
  const frameDevice: PreviewDeviceType =
    effectiveDevice === maxDevice ? "desktop" : effectiveDevice;

  return {
    maxDevice,
    allowedDevices,
    effectiveDevice,
    frameDevice,
    canSwitchDevice: allowedDevices.length > 1,
  };
}
