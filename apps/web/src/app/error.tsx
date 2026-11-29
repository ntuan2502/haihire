"use client";

import { ErrorFallback } from "@/components/shared/error-fallback";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="flex-1 flex flex-col">
      <ErrorFallback error={error} reset={reset} variant="default" />
    </main>
  );
}
