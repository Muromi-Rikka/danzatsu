import { useEffect, useState } from "react";
import {
  DeepResearchProgress,
  type ResearchSection,
  type ResearchSource,
} from "@danzatsu/agent-ui-blocks/deep-research-progress";

const LOGO = (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const BASE: ResearchSource[] = [
  {
    id: "stripe",
    title: "Billing for AI products",
    domain: "stripe.com",
    logo: LOGO,
    status: "queued",
    full: true,
    quote: "Most AI companies now combine a platform fee with usage.",
    mark: "a platform fee with usage",
  },
  {
    id: "github",
    title: "Premium requests in Copilot",
    domain: "github.blog",
    logo: LOGO,
    status: "queued",
    quote: "Every plan includes a monthly allowance of premium requests.",
    mark: "monthly allowance",
  },
  {
    id: "figma",
    title: "AI credits on every plan",
    domain: "figma.com",
    logo: LOGO,
    status: "queued",
    quote: "Seats come with AI credits each month.",
    mark: "AI credits each month",
  },
  {
    id: "notion",
    title: "Notion AI in Business",
    domain: "notion.com",
    logo: LOGO,
    status: "queued",
    quote: "AI agents are now part of the Business plan.",
    mark: "part of the Business plan",
  },
];

const SECTION_TITLES: Record<string, string> = {
  s1: "Pricing models in use",
  s2: "What the big platforms charge",
  s3: "Paying per outcome",
};

function sectionsAt(at: number): ResearchSection[] {
  return Object.entries(SECTION_TITLES).map(([id, title]) => {
    const own = id === "s1" ? 0 : id === "s2" ? 2 : 3;
    if (at > own)
      return {
        id,
        title,
        status: "done",
        summary: "Three per-seat prices, all with a free tier.",
        words: 96,
        cites: BASE.map((entry) => entry.id),
      };
    if (at === own)
      return {
        id,
        title,
        status: "writing",
        summary: "Comparing platform fees with usage credits…",
        words: 48,
        cites: BASE.slice(0, at).map((entry) => entry.id),
      };
    return { id, title, status: "queued" };
  });
}

export default function Example() {
  const [at, setAt] = useState(1);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () => setAt((value) => (value >= BASE.length ? 0 : value + 1)),
      2600,
    );
    return () => window.clearInterval(id);
  }, [running]);

  const sources = BASE.map((entry, index) =>
    Object.assign({}, entry, {
      status:
        index < at ? ("read" as const) : index === at ? ("reading" as const) : ("queued" as const),
    }),
  );

  return (
    <div style={{ width: 680, maxWidth: "100%" }}>
      <DeepResearchProgress
        question="How are SaaS companies pricing AI agents in 2026?"
        agent={{ id: "research", name: "Research agent", model: "Claude Opus 5.5", logo: LOGO }}
        sources={sources}
        sections={sectionsAt(at)}
        elapsed={74 + at * 12}
        status={running ? "running" : "stopped"}
        onStop={() => setRunning(false)}
      />
    </div>
  );
}
