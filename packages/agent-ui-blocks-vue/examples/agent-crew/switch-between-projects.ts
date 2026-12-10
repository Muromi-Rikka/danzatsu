import { defineComponent, h, shallowRef } from "vue";
import {
  AgentCrew,
  type TeamAgent,
  type TeamProject,
  type TeamTool,
} from "@danzatsu/agent-ui-blocks-vue/agent-crew";

const NOW = Date.now();

const ModelLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
      fill: "currentColor",
    }),
  ]);

const GitHubLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M6 5.5v6a5 5 0 0 0 5 5h7",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
    }),
    h("circle", { cx: "6", cy: "4", r: "2", fill: "currentColor" }),
    h("circle", { cx: "18", cy: "18", r: "2", fill: "currentColor" }),
    h("circle", { cx: "6", cy: "13", r: "2", fill: "currentColor" }),
  ]);

const NotionLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("rect", {
      x: "3.5",
      y: "3.5",
      width: "17",
      height: "17",
      rx: "2.5",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M8 17V8l7 9V8",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
    }),
  ]);

const LinearLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", { d: "M4 15 15 4M8 19 19 8M4 9l11 11", stroke: "currentColor", "stroke-width": "2" }),
  ]);

const VercelLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" }, [
    h("path", { d: "M12 4l9 16H3z" }),
  ]);

const TOOLS: Record<string, TeamTool> = {
  github: { logo: h(GitHubLogo), name: "GitHub" },
  notion: { logo: h(NotionLogo), name: "Notion" },
  linear: { logo: h(LinearLogo), name: "Linear" },
  vercel: { logo: h(VercelLogo), name: "Vercel" },
};

const TEAMS: Record<string, TeamAgent> = {
  checkout: {
    id: "lead",
    name: "Lead",
    status: "active",
    activity: "Merging PR #482",
    context: 0.33,
    contextLimit: 200_000,
    model: "Claude Opus",
    modelLogo: h(ModelLogo),
    tools: [TOOLS.linear!, TOOLS.github!],
    task: "Fix the checkout crash on empty carts, get it reviewed and merged",
    started: NOW - 420_000,
    cost: 0.54,
    children: [
      {
        id: "research",
        name: "Researcher",
        status: "done",
        activity: "Found the cause",
        context: 0.52,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.linear!, TOOLS.notion!],
        task: "Find where and why empty carts crash the checkout",
        started: NOW - 390_000,
        ended: NOW - 240_000,
        cost: 0.32,
      },
      {
        id: "coder",
        name: "Coder",
        status: "done",
        activity: "Opened PR #482",
        context: 0.86,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.github!, TOOLS.vercel!],
        task: "Guard empty carts in cart.ts, add tests and open a pull request",
        started: NOW - 300_000,
        ended: NOW - 30_000,
        cost: 0.61,
      },
      {
        id: "review",
        name: "Reviewer",
        status: "waiting",
        activity: "Merge PR #482?",
        context: 0.52,
        contextLimit: 200_000,
        model: "Claude Opus",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.github!],
        task: "Review PR #482 before it merges",
        started: NOW - 80_000,
        cost: 0.28,
      },
    ],
  },
  launch: {
    id: "lead",
    name: "Editor",
    status: "waiting",
    activity: "Publish the post?",
    context: 0.31,
    contextLimit: 200_000,
    model: "Claude Opus",
    modelLogo: h(ModelLogo),
    tools: [TOOLS.notion!, TOOLS.linear!],
    task: "Get the 2.4 launch post written, checked and ready to publish",
    started: NOW - 300_000,
    cost: 0.41,
    children: [
      {
        id: "sources",
        name: "Researcher",
        status: "done",
        activity: "Listed 6 features",
        context: 0.48,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.linear!, TOOLS.github!],
        task: "Collect what changed in 2.4 from the changelog and tickets",
        started: NOW - 290_000,
        ended: NOW - 210_000,
        cost: 0.22,
      },
      {
        id: "writer",
        name: "Writer",
        status: "done",
        activity: "Draft ready",
        context: 0.64,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.notion!],
        task: "Draft the post – 800 words, friendly, with three examples",
        started: NOW - 200_000,
        ended: NOW - 40_000,
        cost: 0.28,
      },
      {
        id: "seo",
        name: "SEO",
        status: "done",
        activity: "Title ready",
        context: 0.31,
        contextLimit: 32_000,
        model: "GLM-5 Air",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.notion!],
        task: "Title, description and links for search",
        started: NOW - 160_000,
        ended: NOW - 90_000,
        cost: 0.08,
      },
    ],
  },
  migrate: {
    id: "lead",
    name: "Lead",
    status: "waiting",
    activity: "Switch production now?",
    context: 0.27,
    contextLimit: 200_000,
    model: "Claude Opus",
    modelLogo: h(ModelLogo),
    tools: [TOOLS.github!, TOOLS.vercel!],
    task: "Move the production database to Postgres 17 without downtime",
    started: NOW - 400_000,
    cost: 0.58,
    children: [
      {
        id: "plan",
        name: "Planner",
        status: "done",
        activity: "Plan with 7 steps",
        context: 0.38,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.linear!],
        task: "Plan the migration steps and the rollback",
        started: NOW - 390_000,
        ended: NOW - 300_000,
        cost: 0.19,
      },
      {
        id: "migrator",
        name: "Migrator",
        status: "done",
        activity: "Copy migrated",
        context: 0.7,
        contextLimit: 200_000,
        model: "Qwen 4 Pro",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.github!, TOOLS.vercel!],
        task: "Run the migration on a copy, then on production",
        started: NOW - 280_000,
        ended: NOW - 60_000,
        cost: 0.45,
      },
      {
        id: "monitor",
        name: "Monitor",
        status: "active",
        activity: "p95 at 91ms",
        context: 0.2,
        contextLimit: 64_000,
        model: "GLM-5 Air",
        modelLogo: h(ModelLogo),
        tools: [TOOLS.vercel!],
        task: "Watch errors and latency during the switch",
        started: NOW - 200_000,
        cost: 0.07,
      },
    ],
  },
};

const PROJECTS: TeamProject[] = [
  { id: "checkout", name: "Fix the checkout crash", working: 3 },
  { id: "launch", name: "Write the launch post", attention: 1 },
  { id: "migrate", name: "Migrate to Postgres 17", working: 2 },
];

export default defineComponent({
  name: "Example",
  setup() {
    const project = shallowRef("checkout");

    return () =>
      h(AgentCrew, {
        root: TEAMS[project.value]!,
        projects: PROJECTS,
        project: project.value,
        onProjectChange: (next: string) => {
          project.value = next;
        },
      });
  },
});
