import type { ReactNode } from "react";
import { AuthGuard } from "@/components/shared";

export default function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthGuard requireOrg={false}>{children}</AuthGuard>;
}
