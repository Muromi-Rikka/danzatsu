import { defineComponent, h } from "vue";
import { AgentWorkbench, type WorkbenchStep } from "@danzatsu/agent-ui-blocks-vue/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user", state: "done" },
  { id: "s2", label: "Reading budget-q4.xlsx", at: "files", state: "done" },
  { id: "s3", label: "Checking Marc's calendar next week", at: "calendar", state: "done" },
  {
    id: "s4",
    label: "Sharing budget-q4.xlsx with Marc",
    at: "drive",
    state: "running",
    running: true,
  },
];

const FILES = [
  {
    id: "budget",
    name: "budget-q4.xlsx",
    meta: "48 KB",
    details: [
      { label: "Type", value: "Excel spreadsheet" },
      { label: "Sheets", value: "3" },
      { label: "Added by", value: "Ryan Brooks" },
      { label: "Added", value: "Today, 9:40" },
    ],
  },
  {
    id: "brief",
    name: "kickoff-brief.docx",
    meta: "6 pages",
    details: [
      { label: "Type", value: "Word document" },
      { label: "Added by", value: "Ryan Brooks" },
      { label: "Added", value: "Yesterday" },
    ],
  },
];

const TOOLS = [
  {
    id: "gmail",
    name: "Gmail",
    scope: "Read & send · ryan@lumen.co",
    last: "Sent the weekly digest",
    when: "2h ago",
    details: [
      { label: "May", value: "Read, draft, send" },
      { label: "Connected", value: "Mar 4" },
    ],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    scope: "Read & book · Work",
    last: "Moved the design review",
    when: "Yesterday",
    details: [
      { label: "May", value: "Read, book, move" },
      { label: "Connected", value: "Feb 12" },
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    scope: "Read & share · Finance",
    last: "Found the Q3 report",
    when: "Mon",
    details: [
      { label: "May", value: "Read, share" },
      { label: "Connected", value: "Jan 30" },
    ],
  },
];

const AGENT = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
  details: [
    { label: "Model", value: "Kimi K2.5" },
    { label: "Asks first", value: "Before it sends mail" },
    { label: "Started", value: "9:41 AM" },
  ],
};

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(AgentWorkbench, {
        title: "Agent workbench",
        user: {
          name: "Ryan Brooks",
          message: "Find 30 minutes with Marc next week and send him the Q4 budget.",
        },
        agent: AGENT,
        steps: STEPS,
        reading: "budget",
        files: FILES,
        tools: TOOLS,
      });
  },
});
