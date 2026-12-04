import type { Metadata } from "next";
import { LandingFooter, LandingNavbar } from "@/components/landing";
import { LegalDocumentView } from "@/components/legal";
import { loadLegalDocument } from "@/lib/legal-documents";

export const metadata: Metadata = {
  title: "Terms of Service | HaiHire",
  description:
    "Review the Terms of Service governing organization workspaces, acceptable use, customer responsibilities, and AI safeguards on HaiHire.",
};

export default function TermsPage() {
  const documents = loadLegalDocument("terms");

  return (
    <div className="relative min-h-screen w-full bg-background font-sans text-foreground selection:bg-primary selection:text-primary-foreground transition-colors duration-300">
      <LandingNavbar />

      <main
        id="main-content"
        className="relative z-10 flex flex-col overflow-x-clip"
      >
        <LegalDocumentView slug="terms" documents={documents} />
      </main>

      <LandingFooter />
    </div>
  );
}
