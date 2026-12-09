import type { Metadata } from "next";
import Link from "next/link";

import { Archive } from "@/components/deck/archive";

export const metadata: Metadata = {
  title: "Projects | Khoi Do",
  description: "Browse Khoi Do’s project archive and case studies.",
  openGraph: {
    title: "Projects | Khoi Do",
    description: "Browse Khoi Do’s project archive and case studies.",
    images: [{ url: "/deck/projects/shape-sign.webp" }],
  },
};

export default function ProjectsPage() {
  return (
    <>
      <nav className="cs__bar arc__bar" aria-label="Main">
        <Link className="mono" href="/">← Home</Link>
        <Link className="mono" href="/#experience">Work experience</Link>
      </nav>
      <main className="arc lit">
        <div className="wrap">
          <Archive />
        </div>
      </main>
    </>
  );
}
