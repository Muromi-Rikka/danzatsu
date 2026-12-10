import { defineComponent, h, onScopeDispose, ref } from "vue";
import { AgentWorkbench, type WorkbenchStep } from "@danzatsu/agent-ui-blocks-vue/agent-workbench";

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

export default defineComponent({
  name: "Example",
  setup() {
    const count = ref(1);
    let timer: number | undefined;
    const schedule = () => {
      timer = window.setTimeout(() => {
        count.value = count.value > STEPS.length ? 1 : count.value + 1;
        schedule();
      }, 1800);
    };
    schedule();
    onScopeDispose(() => window.clearTimeout(timer));

    const steps = () =>
      STEPS.slice(0, Math.min(count.value, STEPS.length)).map((step, index) =>
        Object.assign({}, step, { running: index === count.value - 1 }),
      );

    return () =>
      h(AgentWorkbench, {
        title: "Agent workbench",
        user: {
          name: "Ryan Brooks",
          message: "Find 30 minutes with Marc next week and send him the Q4 budget before we meet.",
        },
        agent: AGENT,
        steps: steps(),
        reading: count.value <= STEPS.length ? READING[count.value - 1] || undefined : undefined,
        done: count.value > STEPS.length,
        files: FILES,
        tools: TOOLS,
      });
  },
});
