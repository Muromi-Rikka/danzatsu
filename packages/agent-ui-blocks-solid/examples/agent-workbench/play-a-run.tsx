import { createSignal, onSettled } from "solid-js";
import {
  AgentWorkbench,
  type WorkbenchStep,
} from "@danzatsu/agent-ui-blocks-solid/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user" },
  { id: "s2", label: "Reading budget-q4.xlsx", at: "files" },
  { id: "s3", label: "Checking Marc's calendar next week", at: "calendar" },
  { id: "s4", label: "Booking Tue 10:30 – 11:00", at: "calendar" },
  { id: "s5", label: "Sharing budget-q4.xlsx with Marc", at: "drive" },
  { id: "s6", label: "Sending the invite to Marc", at: "gmail" },
];

const READING = ["", "budget", "", "", "", ""];

const FILES = [
  {
    id: "budget",
    name: "budget-q4.xlsx",
    meta: "48 KB",
    details: [
      { label: "Type", value: "Excel spreadsheet" },
      { label: "Added by", value: "Ryan Brooks" },
    ],
  },
  { id: "brief", name: "kickoff-brief.docx", meta: "6 pages" },
];

const TOOLS = [
  {
    id: "gmail",
    name: "Gmail",
    scope: "Read & send · ryan@lumen.co",
    last: "Sent the weekly digest",
    when: "2h ago",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    scope: "Read & book · Work",
    last: "Moved the design review",
    when: "Yesterday",
  },
  {
    id: "drive",
    name: "Google Drive",
    scope: "Read & share · Finance",
    last: "Found the Q3 report",
    when: "Mon",
  },
];

const AGENT = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
  details: [
    { label: "Model", value: "Kimi K2.5" },
    { label: "Started", value: "9:41 AM" },
  ],
};

export default function Example() {
  const [count, setCount] = createSignal(1);

  onSettled(() => {
    let timer = 0;
    const tick = () => {
      setCount((value) => (value > STEPS.length ? 1 : value + 1));
      timer = window.setTimeout(tick, 1800);
    };
    timer = window.setTimeout(tick, 1800);
    return () => window.clearTimeout(timer);
  });

  const steps = () =>
    STEPS.slice(0, Math.min(count(), STEPS.length)).map((step, index) =>
      Object.assign({}, step, { running: index === count() - 1 }),
    );

  return (
    <AgentWorkbench
      title="Agent workbench"
      user={{
        name: "Ryan Brooks",
        message: "Find 30 minutes with Marc next week and send him the Q4 budget before we meet.",
      }}
      agent={AGENT}
      steps={steps()}
      reading={count() <= STEPS.length ? READING[count() - 1] || undefined : undefined}
      done={count() > STEPS.length}
      files={FILES}
      tools={TOOLS}
    />
  );
}
