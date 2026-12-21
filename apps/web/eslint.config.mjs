import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const BUTTON_RESTRICTION_PATH = {
  name: "@/components/ui/button",
  message:
    "Import AppButton or appButtonVariants from '@/components/shared' instead of '@/components/ui/button'.",
};

const BADGE_RESTRICTION_PATH = {
  name: "@/components/ui/badge",
  message:
    "Import StatusBadge from '@/components/shared' instead of '@/components/ui/badge'.",
};

const DIALOG_RESTRICTION_PATH = {
  name: "@/components/ui/dialog",
  message:
    "Import FormModal, DetailModal, PreviewModal, or ConfirmDestructiveModal from '@/components/shared' instead of '@/components/ui/dialog'.",
};

const SHEET_RESTRICTION_PATH = {
  name: "@/components/ui/sheet",
  message:
    "Import SlideOver or FilterDrawer from '@/components/shared' instead of '@/components/ui/sheet'.",
};

const BARREL_IMPORT_PATTERNS = [
  {
    group: [
      "@/components/shared/*",
      "!@/components/shared/rich-text-editor",
      "!@/components/shared/authenticated-document-viewer",
      "!@/components/shared/pdf-canvas-viewer",
      "!@/components/shared/error-fallback",
    ],
    message:
      "Import shared components from '@/components/shared' instead of subpath imports (heavy/error-boundary modules excluded).",
  },
  {
    group: ["@/hooks/query-keys", "@/hooks/use-*-queries"],
    message:
      "Import query keys and domain query hooks from '@/hooks/use-queries'.",
  },
  {
    group: ["@/lib/api/*"],
    message: "Import API clients and endpoints from '@/lib/api'.",
  },
  {
    group: ["@/components/providers/*"],
    message: "Import providers and hooks from '@/components/providers'.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "eslint.config.mjs",
    // Copied third-party PDF.js worker bundle:
    "public/pdf.worker.min.mjs",
  ]),
  {
    settings: {
      react: {
        version: "19.3",
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            BUTTON_RESTRICTION_PATH,
            BADGE_RESTRICTION_PATH,
            DIALOG_RESTRICTION_PATH,
            SHEET_RESTRICTION_PATH,
          ],
          patterns: BARREL_IMPORT_PATTERNS,
        },
      ],
    },
  },
  {
    // Barrel source directories (and co-located unit specs) may reference sibling subpaths directly,
    // while still respecting the global AppButton restriction on '@/components/ui/button'.
    files: [
      "src/components/shared/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      "src/lib/api/**/*.{ts,tsx}",
      "src/components/providers/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [BUTTON_RESTRICTION_PATH, BADGE_RESTRICTION_PATH],
        },
      ],
    },
  },
  {
    // MobileDrawer is a left-side navigation drawer wrapping shadcn Sheet directly.
    files: ["src/components/layout/mobile-drawer.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            BUTTON_RESTRICTION_PATH,
            BADGE_RESTRICTION_PATH,
            DIALOG_RESTRICTION_PATH,
          ],
          patterns: BARREL_IMPORT_PATTERNS,
        },
      ],
    },
  },
  {
    // AppButton/StatusBadge wrap vanilla shadcn primitives; upstream src/components/ui stays untouched.
    files: [
      "src/components/shared/app-button.tsx",
      "src/components/shared/status-badge.tsx",
      "src/components/ui/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    // Stock upstream shadcn/ui SidebarMenuSkeleton uses Math.random() inside useMemo;
    // keep upstream src/components/ui untouched so `shadcn add --overwrite` works cleanly.
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-hooks/purity": "off",
    },
  },
]);

export default eslintConfig;
