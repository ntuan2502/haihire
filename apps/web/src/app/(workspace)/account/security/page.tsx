"use client";

import { useAuth } from "@/context/auth-context";
import { AccountPasswordCard } from "@/components/settings/account/account-password-card";
import { AccountSessionsCard } from "@/components/settings/account/account-sessions-card";
import { AccountSecurityLogCard } from "@/components/settings/account/account-security-log-card";

export default function AccountSecurityPage() {
  const { setSession } = useAuth();

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-5 space-y-6 min-w-0">
        <AccountPasswordCard setSession={setSession} />
      </div>
      <div className="xl:col-span-7 space-y-6 min-w-0">
        <AccountSessionsCard />
        <AccountSecurityLogCard />
      </div>
    </div>
  );
}
