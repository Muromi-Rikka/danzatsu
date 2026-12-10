import { defineComponent, h } from "vue";
import { AgentCrew, type TeamAgent, type TeamTool } from "@danzatsu/agent-ui-blocks-vue/agent-crew";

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

const VercelLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" }, [
    h("path", { d: "M12 4l9 16H3z" }),
  ]);

const LinearLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", { d: "M4 15 15 4M8 19 19 8M4 9l11 11", stroke: "currentColor", "stroke-width": "2" }),
  ]);

const TOOLS: Record<string, TeamTool> = {
  github: { logo: h(GitHubLogo), name: "GitHub" },
  vercel: { logo: h(VercelLogo), name: "Vercel" },
  linear: { logo: h(LinearLogo), name: "Linear" },
};

const ROOT: TeamAgent = {
  id: "lead",
  name: "Lead",
  status: "active",
  activity: "Reviewing the patch",
  context: 0.24,
  contextLimit: 200_000,
  model: "Claude Opus",
  modelLogo: h(ModelLogo),
  tools: [TOOLS.linear!],
  task: "Fix the checkout crash on empty carts, get it reviewed and merged",
  started: Date.now() - 420_000,
  cost: 0.24,
  children: [
    {
      id: "coder",
      name: "Coder",
      status: "active",
      activity: "Editing cart.ts",
      context: 0.68,
      contextLimit: 200_000,
      model: "Qwen 4 Pro",
      modelLogo: h(ModelLogo),
      task: "Guard empty carts in cart.ts, add tests and open a pull request",
      started: Date.now() - 42_000,
      cost: 0.52,
      tools: [TOOLS.github!, TOOLS.vercel!],
      last: { from: "Lead", text: "Guard empty carts, add tests" },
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
      task: "Review PR #482 before it merges",
      started: Date.now() - 80_000,
      cost: 0.28,
      tools: [TOOLS.github!],
    },
  ],
};

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(AgentCrew, { title: "Fix the checkout crash", root: ROOT });
  },
});
