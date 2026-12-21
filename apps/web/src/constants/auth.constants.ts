let warnedMissingDemoPassword = false;

export const DEMO_SEED_PASSWORD =
  process.env.NEXT_PUBLIC_DEMO_SEED_PASSWORD || "";
export const DEMO_PASSWORD = DEMO_SEED_PASSWORD;

/**
 * Double gate for demo login:
 * 1. NEXT_PUBLIC_ENABLE_DEMO_LOGIN must be strictly "true"
 * 2. NODE_ENV must NOT be "production"
 * 3. NEXT_PUBLIC_DEMO_SEED_PASSWORD must be defined and non-empty
 */
export const isDemoLoginEnabled = (): boolean => {
  const isEnabledFlag = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";
  const isNotProduction = process.env.NODE_ENV !== "production";
  const hasPassword = Boolean(process.env.NEXT_PUBLIC_DEMO_SEED_PASSWORD);

  if (isEnabledFlag && isNotProduction && !hasPassword) {
    if (!warnedMissingDemoPassword) {
      console.warn(
        "[Auth] NEXT_PUBLIC_DEMO_SEED_PASSWORD is not set. Demo login form is disabled.",
      );
      warnedMissingDemoPassword = true;
    }
    return false;
  }

  return isEnabledFlag && isNotProduction && hasPassword;
};

export const resetWarnedMissingDemoPassword = (): void => {
  warnedMissingDemoPassword = false;
};

export const DEMO_ACCOUNTS = {
  ADMIN: {
    email: "admin@tun.io.vn",
    firstName: "Demo",
    lastName: "Admin",
    name: "Demo Admin",
    initials: "AD",
    role: "ADMIN" as const,
    badge: "Super Admin",
    descriptionKey: "auth.demoAdminDesc" as const,
    description: "ADMIN across both organizations (demo-1 VI, demo-2 EN)",
  },
  ADMIN_1: {
    email: "admin1@tun.io.vn",
    firstName: "Admin 1",
    lastName: "Demo",
    name: "Demo Admin 1",
    initials: "A1",
    role: "ADMIN" as const,
    badge: "Demo 1 (VI)",
    descriptionKey: "auth.demoAdmin1Desc" as const,
    description: "Owner demo-1 (VI) • RECRUITER in demo-2 (EN)",
  },
  ADMIN_2: {
    email: "admin2@tun.io.vn",
    firstName: "Admin 2",
    lastName: "Demo",
    name: "Demo Admin 2",
    initials: "A2",
    role: "ADMIN" as const,
    badge: "Demo 2 (EN)",
    descriptionKey: "auth.demoAdmin2Desc" as const,
    description: "Owner demo-2 (EN) • HIRING_MANAGER in demo-1 (VI)",
  },
} as const;
