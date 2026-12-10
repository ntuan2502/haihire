"use client";

import { Suspense } from "react";
import { LoadingSpinner } from "@/components/shared";
import { CandidateDetailView } from "./candidate-detail-view";

export default function CandidateDetailPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <CandidateDetailView />
    </Suspense>
  );
}
