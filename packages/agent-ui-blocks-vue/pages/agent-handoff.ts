import { defineComponent, h, onScopeDispose, shallowRef } from "vue";
import {
  AgentHandoff,
  type Relay,
  type RelayAgent,
  type RelayItem,
  type RelayTask,
} from "@danzatsu/agent-ui-blocks-vue/agent-handoff";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const SlackMark_INNER = [
  '<g transform="translate(0 0)">\n            <path\n              d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.35',
  '49Z"\n              fill="#36C5F0"\n            ></path>\n            <path\n              d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.598',
  '4 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"\n              fill="#36C5F0"\n            ></path>\n          </g>\n          <g transform="translate(26.28 0)">\n            <path\n              d="M13.12',
  '44 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"\n              fill="#2EB67D"\n            ></path>\n     ',
  '       <path\n              d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561',
  ' 10.4785 5.2392V18.3575Z"\n              fill="#2EB67D"\n            ></path>\n          </g>\n          <g transform="translate(0 26.28)">\n            <path\n              d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5',
  '.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"\n              fill="#E01E5A"\n            ></path>\n            <path\n              d="M13.1157 5.2392C13.1157 2.35561 15.4713 ',
  '0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"\n              fill="#E01E5A"\n            ></path>\n    ',
  '      </g>\n          <g transform="translate(26.28 26.28)">\n            <path\n              d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5',
  '941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"\n              fill="#ECB22E"\n            ></path>\n            <path\n              d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.436',
  '2e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"\n              fill="#ECB22E"\n            ></path>\n          </g>',
].join("");

const SlackMark = () =>
  h("svg", {
    viewBox: "0 0 49.883 49.877",
    fill: "none",
    "aria-hidden": "true",
    innerHTML: SlackMark_INNER,
  });

const GitHubMark_INNER =
  '<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>';

const GitHubMark = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    style: { color: "var(--ui-ahc-strong, #181717)" },
    innerHTML: GitHubMark_INNER,
  });

const NotionMark_INNER = [
  '<path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c',
  ".841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6",
  ".952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-",
  '.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"><',
  "/path>",
].join("");

const NotionMark = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    style: { color: "var(--ui-ahc-strong, #000)" },
    innerHTML: NotionMark_INNER,
  });

const AGENT_IDS = ["research", "writer", "reviewer"];

function makeAgents(): RelayAgent[] {
  return [
    {
      id: "research",
      name: "Researcher",
      model: "Claude Opus 5.5",
      avatar: h(ModelMark, { vendor: "claude" }),
      description: "Finds the sources, pulls the facts and decides the angle.",
      cost: 1.24,
      tools: [
        { name: "Read refund threads in #support", logo: SlackMark(), detail: "50" },
        { name: "Open the refund policy", logo: GitHubMark() },
      ],
    },
    {
      id: "writer",
      name: "Writer",
      model: "GPT-5",
      avatar: h(ModelMark, { vendor: "openai" }),
      description: "Turns the brief into a first draft in the team’s voice.",
      cost: 0.57,
      tools: [
        { name: "Draft the macro", logo: NotionMark(), detail: "6" },
        { name: "Rewrite the tone", logo: NotionMark(), detail: "2" },
      ],
    },
    {
      id: "reviewer",
      name: "Reviewer",
      model: "Gemini 3.8 Pro",
      avatar: h(ModelMark, { vendor: "gemini" }),
      description: "Checks every claim against its source before it ships.",
      cost: 0.3,
      tools: [{ name: "Verify each claim", logo: GitHubMark(), detail: "31" }],
    },
  ];
}

function makeItems(): RelayItem[] {
  return [
    { id: "good", label: "50 good replies", kind: "source" },
    { id: "pol", label: "refund-policy.md", kind: "file" },
    {
      id: "edge",
      label: "2 edge cases",
      kind: "note",
      lost: true,
      why: "Cut when the replies were summarized – they were in the long tail.",
    },
    { id: "spec", label: "endpoints.yaml", kind: "file" },
    { id: "ex", label: "3 examples", kind: "source" },
    { id: "aud", label: "Write for integrators", kind: "decision" },
    { id: "steps", label: "first-run.md", kind: "file" },
    { id: "drop", label: "Where teams drop off", kind: "fact" },
    { id: "one", label: "One step only", kind: "decision" },
    { id: "d", label: "Draft v2", kind: "file" },
    { id: "ex2", label: "3 examples", kind: "source" },
    { id: "d0", label: "Email draft", kind: "file" },
    { id: "t0", label: "Tone: friendly", kind: "note" },
    { id: "d2", label: "Macro draft", kind: "file" },
    { id: "t", label: "Tone: warm", kind: "note" },
  ];
}

function makeTasks(): RelayTask[] {
  return [
    {
      id: "macro",
      title: "Support macro for refunds",
      logo: SlackMark(),
      status: "done",
      agent: "reviewer",
      note: "Looks good",
    },
    {
      id: "api",
      title: "API release notes",
      logo: GitHubMark(),
      status: "done",
      agent: "reviewer",
      note: "Looks good",
    },
    {
      id: "onboard",
      title: "Onboarding email",
      logo: NotionMark(),
      status: "done",
      agent: "reviewer",
      note: "Looks good",
    },
    {
      id: "changelog",
      title: "Changelog v2",
      logo: GitHubMark(),
      status: "todo",
    },
    {
      id: "pricing",
      title: "Pricing page copy",
      logo: NotionMark(),
      status: "todo",
    },
    {
      id: "launch",
      title: "Launch post",
      logo: NotionMark(),
      status: "todo",
    },
    {
      id: "churn",
      title: "Reply to churned team",
      logo: SlackMark(),
      status: "todo",
    },
  ];
}

function makeRelays(): Relay[] {
  return [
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
      items: ["d0", "t0"],
    },
    {
      id: "api-0",
      from: "research",
      to: "writer",
      task: "API release notes",
      items: ["spec", "ex", "aud"],
    },
    {
      id: "macro-0",
      from: "research",
      to: "writer",
      task: "Support macro for refunds",
      items: ["good", "pol", "edge"],
    },
    {
      id: "api-1",
      from: "writer",
      to: "reviewer",
      task: "API release notes",
      items: ["d", "ex2"],
    },
    {
      id: "macro-1",
      from: "writer",
      to: "reviewer",
      task: "Support macro for refunds",
      items: ["d2", "t"],
    },
  ];
}

const NOTES = ["Reading sources", "Drafting", "Checking claims"];
const RATE: Record<string, number> = { research: 0.0031, writer: 0.0017, reviewer: 0.0011 };
const COSTS: Record<string, { cost: number }> = {
  research: { cost: 1.24 },
  writer: { cost: 0.57 },
  reviewer: { cost: 0.3 },
};
const RIDE = 3000;
const GAP = 1750;
const IDLE_START = 14;
const IDLE_RESET = 60;

function researchItems(title: string): RelayItem[] {
  return [
    { id: "brief", label: `${title.toLowerCase().split(" ")[0]}-brief.md`, kind: "file" },
    { id: "sources", label: "12 sources", kind: "source" },
    { id: "angle", label: "Lead with fallback", kind: "decision" },
    {
      id: "quotes",
      label: "3 user quotes",
      kind: "note",
      lost: true,
      why: "Over the Writer's 32k context budget – summarized away before the handoff.",
    },
  ];
}

function writerItems(): RelayItem[] {
  return [
    { id: "draft", label: "Draft v1", kind: "file" },
    { id: "tone", label: "Tone: confident", kind: "note" },
    { id: "p95", label: "p95 1.9s → 1.2s", kind: "fact" },
    {
      id: "sources2",
      label: "12 sources",
      kind: "source",
      lost: true,
      why: "Only the draft went on – the sources behind its numbers stayed with the Researcher's notes.",
    },
  ];
}

interface Flight {
  task: string;
  at: number;
  since: number;
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const tasks = shallowRef<RelayTask[]>(makeTasks());
    const relays = shallowRef<Relay[]>(makeRelays());
    const items = shallowRef<RelayItem[]>(makeItems());
    const costs = shallowRef(COSTS);

    const stopped = shallowRef(false);
    const flights: Flight[] = [];
    let idle = 0;
    const restored: string[] = [];
    const gaps: { task: string; at: number; due: number }[] = [];

    const assign = (taskId: string, at: number) => {
      const task = tasks.value.find((entry) => entry.id === taskId);
      if (!task) return;
      const agent = makeAgents()[at];
      if (!agent) return;
      tasks.value = tasks.value.map((entry) =>
        entry.id === taskId
          ? Object.assign({}, entry, {
              status: "working" as const,
              agent: agent.id,
              note: NOTES[at],
            })
          : entry,
      );
      flights.push({ task: taskId, at, since: performance.now() });
      idle = 0;
    };

    const restore = (_relay: Relay, item: RelayItem) => {
      restored.push(item.id);
      items.value = items.value.map((entry) =>
        entry.id === item.id ? Object.assign({}, entry, { lost: false, why: undefined }) : entry,
      );
    };

    if (!bare) {
      const tick = window.setInterval(() => {
        if (stopped.value) return;
        const now = performance.now();
        const due = gaps.filter((gap) => now >= gap.due);
        gaps.splice(0, gaps.length, ...gaps.filter((gap) => now < gap.due));
        for (const gap of due) {
          flights.push({ task: gap.task, at: gap.at, since: performance.now() });
          assign(gap.task, gap.at);
        }
        if (flights.length > 0) {
          const next = Object.assign({}, costs.value);
          for (const flight of flights) {
            const agent = AGENT_IDS[flight.at];
            if (!agent) continue;
            const current = next[agent] ?? { cost: 0 };
            next[agent] = { cost: current.cost + (RATE[agent] ?? 0) };
          }
          costs.value = next;
        }
        const landed = flights.filter((flight) => now - flight.since >= RIDE);
        flights.splice(0, flights.length, ...flights.filter((flight) => now - flight.since < RIDE));
        for (const flight of landed) {
          const task = tasks.value.find((entry) => entry.id === flight.task);
          if (!task) continue;
          if (flight.at < AGENT_IDS.length - 1) {
            const id = `${flight.task}-${flight.at}-${Math.round(now)}`;
            const source = flight.at === 0 ? researchItems(task.title) : writerItems();
            const made = source.map((entry) =>
              Object.assign({}, entry, { id: `${id}-${entry.id}` }),
            );
            const carried = relays.value.concat({
              id,
              from: AGENT_IDS[flight.at]!,
              to: AGENT_IDS[flight.at + 1]!,
              task: task.title,
              items: made.map((entry) => entry.id),
            });
            relays.value = carried;
            items.value = items.value.concat(made);
            tasks.value = tasks.value.map((entry) =>
              entry.id === flight.task
                ? Object.assign({}, entry, { agent: undefined, note: undefined })
                : entry,
            );
            gaps.push({ task: flight.task, at: flight.at + 1, due: now + GAP });
          } else {
            const missing = !restored.some((entry) => entry.endsWith("sources2"));
            tasks.value = tasks.value.map((entry) =>
              entry.id === flight.task
                ? Object.assign({}, entry, {
                    status: missing ? ("warning" as const) : ("done" as const),
                    note: missing ? "2 claims unchecked" : "Looks good",
                  })
                : entry,
            );
          }
        }
        const busy = flights.length > 0 || tasks.value.some((entry) => entry.status === "working");
        if (!busy) idle += 1;
        const nextTodo = tasks.value.toReversed().find((entry) => entry.status === "todo");
        if (!busy && idle === IDLE_START && nextTodo) {
          assign(nextTodo.id, 0);
        } else if (!busy && idle > IDLE_RESET && !nextTodo) {
          idle = 0;
          restored.length = 0;
          tasks.value = makeTasks();
          relays.value = makeRelays();
          items.value = makeItems();
          costs.value = COSTS;
        }
      }, 100);
      onScopeDispose(() => {
        window.clearInterval(tick);
      });
    }

    const stop = () => {
      stopped.value = true;
    };

    return () => {
      const agents = makeAgents().map((agent) => Object.assign({}, agent, costs.value[agent.id]));

      return h(
        "div",
        { onPointerdownCapture: stop, onPointercancelCapture: stop, onKeydownCapture: stop },
        [
          h(AgentHandoff, {
            agents,
            relays: relays.value,
            items: items.value,
            tasks: tasks.value,
            onAssign: (task: RelayTask, agent: RelayAgent) => {
              stopped.value = true;
              assign(
                task.id,
                AGENT_IDS.findIndex((entry) => entry === agent.id),
              );
            },
            onRestore: restore,
          }),
        ],
      );
    };
  },
});
