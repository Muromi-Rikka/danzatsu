import { defineComponent, h, onScopeDispose, ref } from "vue";
import {
  AgentWorkbench,
  type WorkbenchStep,
  type WorkbenchTool,
} from "@danzatsu/agent-ui-blocks-vue/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user", state: "done" },
  { id: "s2", label: "Checking Marc's calendar next week", at: "calendar", state: "done" },
  { id: "s3", label: "Sending the invite to Marc", at: "gmail", state: "running", running: true },
];

const BASE_TOOLS: WorkbenchTool[] = [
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

const UPDATES: Partial<Record<string, Pick<WorkbenchTool, "last" | "when">>> = {
  calendar: { last: "Booked Tue 10:30 – 11:00", when: "Just now" },
  gmail: { last: "Sent the invite to Marc", when: "Just now" },
};

export default defineComponent({
  name: "Example",
  setup() {
    const tick = ref(0);
    const timer = setInterval(() => {
      tick.value = (tick.value + 1) % 3;
    }, 2200);
    onScopeDispose(() => clearInterval(timer));

    const tools = (): WorkbenchTool[] =>
      BASE_TOOLS.map((tool) => {
        const update = tick.value > 0 ? UPDATES[tool.id] : undefined;
        return update ? Object.assign({}, tool, update) : tool;
      });

    return () =>
      h(AgentWorkbench, {
        title: "What each tool did for this request",
        user: {
          name: "Ryan Brooks",
          message: "Find 30 minutes with Marc next week and send him the Q4 budget.",
        },
        agent: { id: "assistant", name: "Assistant", subtitle: "Works in your Google account" },
        steps: STEPS,
        tools: tools(),
      });
  },
});
