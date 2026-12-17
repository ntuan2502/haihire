import { SectionCard, type SectionCardProps } from "@/components/shared";

export function SettingsCard({ className, ...props }: SectionCardProps) {
  return <SectionCard className={className} {...props} />;
}
