import type { ComponentProps } from "react";
import { SectionCard } from "@/components/shared";

export function SettingsCard({ className, ...props }: ComponentProps<"div">) {
  return <SectionCard className={className} {...props} />;
}
