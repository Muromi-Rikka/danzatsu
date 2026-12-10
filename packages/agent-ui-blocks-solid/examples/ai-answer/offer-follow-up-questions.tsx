import { createMemo, createSignal } from "solid-js";
import { AiAnswer, type AnswerSource } from "@danzatsu/agent-ui-blocks-solid/ai-answer";

function Tile(props: { bg: string; letter: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" fill={props.bg} />
      <text
        x="12"
        y="16.5"
        text-anchor="middle"
        font-family="Inter, sans-serif"
        font-size="11"
        font-weight="700"
        fill={props.bg === "#fff" ? "#111" : "rgba(255,255,255,0.95)"}
      >
        {props.letter}
      </text>
    </svg>
  );
}

const ANSWERS: Record<string, string> = {
  "Where should we hold the team offsite in Lisbon?": `**Alfama** is the best fit: walkable, quiet in the mornings and inside the budget you set [1].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights [3].`,
  "What does the budget cover?": `The €4,500 budget covers three nights for 12 people: **€2,880** for the houses and about **€1,200** for flights, leaving a little for dinners [1][3].

- Breakfast is not included, so plan a caterer for the mornings.`,
  "Who can make which dates?": `Everyone can make **14–16 May**; Jonas joins on the 15th [2].

- Sofia and Theo need to leave by Saturday evening.`,
};

export default function Example() {
  const [question, setQuestion] = createSignal("Where should we hold the team offsite in Lisbon?");
  const sources = createMemo<AnswerSource[]>(() => [
    {
      name: "Notion",
      title: "Offsite plan – shortlist and budget",
      href: "https://www.notion.so",
      icon: <Tile bg="#fff" letter="N" />,
      snippet: "Shortlist: Alfama, Baixa, LX Factory. Budget €4,500 for three nights, 12 people.",
    },
    {
      name: "Slack",
      title: "#team-offsite – who can make which dates",
      href: "https://slack.com",
      icon: <Tile bg="#4a154b" letter="S" />,
      snippet: "14–16 May works for everyone. Jonas can only fly in on the 15th.",
    },
    {
      name: "Airbnb",
      title: "Two linked houses in Alfama, sleeps 14",
      href: "https://www.airbnb.com",
      icon: <Tile bg="#fff" letter="A" />,
      snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
    },
  ]);

  return (
    <div style={{ display: "grid", width: "100%", "max-width": "640px" }}>
      <AiAnswer
        question={question()}
        sources={sources()}
        answer={ANSWERS[question()] ?? ""}
        followUps={Object.keys(ANSWERS).filter((entry) => entry !== question())}
        onFollowUp={(next) => setQuestion(() => next)}
      />
    </div>
  );
}
