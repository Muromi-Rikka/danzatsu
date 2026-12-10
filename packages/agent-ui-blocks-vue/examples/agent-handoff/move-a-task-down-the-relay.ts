import { defineComponent, h, shallowRef, watch } from "vue";
import {
  AgentHandoff,
  type Relay,
  type RelayAgent,
  type RelayItem,
  type RelayTask,
} from "@danzatsu/agent-ui-blocks-vue/agent-handoff";

const AGENTS: RelayAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    description: "Finds the sources and the angle.",
    cost: 1.24,
  },
  {
    id: "writer",
    name: "Writer",
    model: "GPT-5",
    description: "Turns the brief into a first draft.",
    cost: 0.57,
  },
  {
    id: "reviewer",
    name: "Reviewer",
    model: "Gemini 3.8 Pro",
    description: "Checks every claim before it ships.",
    cost: 0.3,
  },
];

const ITEMS: RelayItem[] = [
  { id: "steps", label: "first-run.md", kind: "file" },
  { id: "drop", label: "Where teams drop off", kind: "fact" },
  { id: "one", label: "One step only", kind: "decision" },
  { id: "d0", label: "Draft v1", kind: "file" },
  { id: "tone", label: "Tone: warm", kind: "note" },
];

const RELAYS: Relay[] = [
  {
    id: "onboard-0",
    from: "research",
    to: "writer",
    task: "Onboarding email",
    items: ["steps", "drop", "one"],
  },
  {
    id: "onboard-1",
    from: "writer",
    to: "reviewer",
    task: "Onboarding email",
    items: ["d0", "tone"],
  },
];

const TASKS: RelayTask[] = [
  { id: "onboard", title: "Onboarding email", status: "todo" },
  { id: "changelog", title: "Changelog v2", status: "todo" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const tasks = shallowRef<RelayTask[]>(TASKS);

    watch(
      tasks,
      (list, _previous, onCleanup) => {
        if (!list.some((task) => task.status === "working")) return;
        const timer = window.setTimeout(() => {
          tasks.value = tasks.value.map((task) =>
            task.status === "working" ? { ...task, status: "done", note: "Looks good" } : task,
          );
        }, 2600);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true },
    );

    return () =>
      h(AgentHandoff, {
        agents: AGENTS,
        relays: RELAYS,
        items: ITEMS,
        tasks: tasks.value,
        onAssign: (task: RelayTask, agent: RelayAgent) => {
          tasks.value = tasks.value.map((entry) =>
            entry.id === task.id
              ? { ...entry, status: "working", agent: agent.id, note: `Handing to ${agent.name}` }
              : entry,
          );
        },
      });
  },
});
