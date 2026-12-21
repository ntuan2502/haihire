"use client";

import type { ComponentProps, ElementType, ReactNode } from "react";
import Link from "next/link";
import type { VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";

export type AppButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;
export type AppButtonSize = Exclude<
  NonNullable<VariantProps<typeof buttonVariants>["size"]>,
  "sm" | "icon-sm"
>;
export type AppButtonTone = "emerald" | "amber";

const SIZE_CLASSES: Record<AppButtonSize, string> = {
  default: "h-8 px-3.5 gap-1.5 text-sm [&_svg]:size-3.5",
  xs: "h-7 px-2.5 gap-1 text-xs font-medium [&_svg]:size-3",
  lg: "h-10 px-5 gap-2 text-sm font-semibold [&_svg]:size-4",
  icon: "size-8 [&_svg]:size-3.5",
  "icon-xs":
    "size-6 [@media(pointer:coarse)]:size-7 relative [@media(pointer:coarse)]:after:content-[''] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-y-1 [@media(pointer:coarse)]:after:inset-x-0 [&_svg]:size-3",
  "icon-lg": "size-10 [&_svg]:size-4",
};

const TONE_CLASSES: Record<AppButtonTone, string> = {
  emerald: "bg-emerald-600 hover:bg-emerald-700 text-white",
  amber:
    "bg-amber-700 text-white hover:bg-amber-800 focus-visible:ring-amber-600/30 dark:bg-amber-600 dark:hover:bg-amber-700",
};

const RESPONSIVE_ICON_ONLY_CLASSES: Partial<Record<AppButtonSize, string>> = {
  default:
    "w-8 px-0 has-[>svg]:px-0 gap-0 sm:w-auto sm:px-3.5 sm:has-[>svg]:px-3 sm:gap-1.5",
  xs: "w-7 px-0 has-[>svg]:px-0 gap-0 sm:w-auto sm:px-2.5 sm:has-[>svg]:px-1.5 sm:gap-1",
  lg: "w-10 px-0 has-[>svg]:px-0 gap-0 sm:w-auto sm:px-5 sm:has-[>svg]:px-4 sm:gap-2",
};

function getWeightClass(
  variant: AppButtonVariant,
  size: AppButtonSize,
): string {
  if (size !== "default") return "";
  if (
    variant === "outline" ||
    variant === "ghost" ||
    variant === "secondary" ||
    variant === "link"
  ) {
    return "font-medium";
  }
  return "font-semibold shadow-xs";
}

function getAppOverrideClasses({
  variant = "default",
  size = "default",
  tone,
}: {
  variant?: AppButtonVariant | null;
  size?: AppButtonSize | null;
  tone?: AppButtonTone;
}): string {
  const resolvedVariant = variant ?? "default";
  const resolvedSize = size ?? "default";
  return cn(
    "cursor-pointer active:scale-[0.985]",
    SIZE_CLASSES[resolvedSize],
    getWeightClass(resolvedVariant, resolvedSize),
    tone && TONE_CLASSES[tone],
  );
}

/**
 * ClassName builder combining shadcn `buttonVariants` with HaiHire's standardized
 * `AppButton` sizing, cursor, typography, and semantic tone overrides.
 */
export function appButtonVariants({
  variant = "default",
  size = "default",
  tone,
  className,
}: {
  variant?: AppButtonVariant | null;
  size?: AppButtonSize | null;
  tone?: AppButtonTone;
  className?: string;
} = {}): string {
  return cn(
    buttonVariants({ variant, size }),
    getAppOverrideClasses({ variant, size, tone }),
    className,
  );
}

export type AppButtonProps = Omit<
  ComponentProps<typeof Button>,
  "children" | "size"
> & {
  size?: AppButtonSize | null;
  icon?: ElementType;
  iconPosition?: "left" | "right";
  pending?: boolean;
  tone?: AppButtonTone;
  responsiveIconOnly?: boolean;
  mobileLabel?: ReactNode;
  href?: string;
  target?: string;
  rel?: string;
  prefetch?: boolean;
  children?: ComponentProps<typeof Button>["children"];
};

function getIconSizeClass(size: AppButtonSize): string {
  if (size === "xs" || size === "icon-xs") return "size-3";
  if (size === "lg" || size === "icon-lg") return "size-4";
  return "size-3.5";
}

/**
 * Unified button component for all actions and link-buttons across HaiHire.
 * Wraps the vanilla shadcn `Button` primitive without modifying `components/ui/`,
 * placing optional icons consistently on the left of labels and managing loading state.
 */
export function AppButton({
  children,
  className,
  variant = "default",
  size = "default",
  icon: Icon,
  iconPosition = "left",
  pending = false,
  tone,
  responsiveIconOnly = false,
  mobileLabel,
  disabled,
  asChild = false,
  href,
  target,
  rel,
  prefetch,
  title,
  "aria-label": ariaLabel,
  ...props
}: AppButtonProps) {
  const resolvedVariant: AppButtonVariant = variant ?? "default";
  const resolvedSize: AppButtonSize = size ?? "default";
  const isDisabled = Boolean(disabled || pending);
  const isResponsiveIconOnly = Boolean(responsiveIconOnly && children);
  const hasMobileLabel = Boolean(mobileLabel && !isResponsiveIconOnly);
  const stringChildren = typeof children === "string" ? children : undefined;
  const resolvedTitle =
    title ?? (isResponsiveIconOnly ? stringChildren : undefined);
  const resolvedAriaLabel =
    ariaLabel ?? (hasMobileLabel ? stringChildren : undefined);

  const overrideClasses = cn(
    getAppOverrideClasses({
      variant: resolvedVariant,
      size: resolvedSize,
      tone,
    }),
    isResponsiveIconOnly && RESPONSIVE_ICON_ONLY_CLASSES[resolvedSize],
    className,
  );

  if (asChild && !href) {
    return (
      <Button
        {...props}
        asChild
        variant={resolvedVariant}
        size={resolvedSize}
        disabled={isDisabled}
        aria-busy={pending || undefined}
        aria-label={resolvedAriaLabel}
        title={resolvedTitle}
        className={overrideClasses}
      >
        {children}
      </Button>
    );
  }

  const ActionIcon = pending ? Loader2 : Icon;
  const iconNode = ActionIcon ? (
    <ActionIcon
      className={cn(
        getIconSizeClass(resolvedSize),
        "shrink-0",
        pending && "animate-spin",
      )}
      aria-hidden="true"
    />
  ) : null;

  const renderedLabel = isResponsiveIconOnly ? (
    <span className="sr-only sm:not-sr-only">{children}</span>
  ) : hasMobileLabel ? (
    <>
      <span className="sm:hidden">{mobileLabel}</span>
      <span className="hidden sm:inline">{children}</span>
    </>
  ) : (
    children
  );

  const content = (
    <>
      {(pending || iconPosition === "left") && iconNode}
      {renderedLabel}
      {!pending && iconPosition === "right" && iconNode}
    </>
  );

  if (href && !isDisabled) {
    return (
      <Button
        {...props}
        asChild
        variant={resolvedVariant}
        size={resolvedSize}
        aria-busy={pending || undefined}
        aria-label={resolvedAriaLabel}
        title={resolvedTitle}
        className={overrideClasses}
      >
        <Link href={href} target={target} rel={rel} prefetch={prefetch}>
          {content}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      {...props}
      variant={resolvedVariant}
      size={resolvedSize}
      disabled={isDisabled}
      aria-busy={pending || undefined}
      aria-label={resolvedAriaLabel}
      title={resolvedTitle}
      className={overrideClasses}
    >
      {content}
    </Button>
  );
}
