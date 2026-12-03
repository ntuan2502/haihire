import type { Metadata } from "next";
import { LandingFooter, LandingNavbar } from "@/components/landing";
import { RoadmapView } from "@/components/roadmap";

export const metadata: Metadata = {
  title: "Product Roadmap | HaiHire",
  description:
    "Explore shipped capabilities, compliance initiatives, and upcoming ATS features on the HaiHire product roadmap.",
};

export default function RoadmapPage() {
  return (
    <div className="relative min-h-screen w-full bg-background font-sans text-foreground selection:bg-primary selection:text-primary-foreground transition-colors duration-300">
      <LandingNavbar />

      <main
        id="main-content"
        className="relative z-10 flex flex-col overflow-x-clip"
      >
        <RoadmapView />
      </main>

      <LandingFooter />
    </div>
  );
}
