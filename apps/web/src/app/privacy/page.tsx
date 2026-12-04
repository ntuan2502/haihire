import type { Metadata } from "next";
import { LandingFooter, LandingNavbar } from "@/components/landing";
import { LegalDocumentView } from "@/components/legal";
import { loadLegalDocument } from "@/lib/legal-documents";

export const metadata: Metadata = {
  title: "Privacy Policy | HaiHire",
  description:
    "Learn how HaiHire collects, isolates, processes, and protects personal data across recruiter workspaces and candidate applications.",
};

export default function PrivacyPage() {
  const documents = loadLegalDocument("privacy");

  return (
    <div className="relative min-h-screen w-full bg-background font-sans text-foreground selection:bg-primary selection:text-primary-foreground transition-colors duration-300">
      <LandingNavbar />

      <main
        id="main-content"
        className="relative z-10 flex flex-col overflow-x-clip"
      >
        <LegalDocumentView slug="privacy" documents={documents} />
      </main>

      <LandingFooter />
    </div>
  );
}
