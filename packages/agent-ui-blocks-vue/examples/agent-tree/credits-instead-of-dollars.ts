import { defineComponent, h, shallowRef } from "vue";
import { AgentTree, type TreeAgent } from "@danzatsu/agent-ui-blocks-vue/agent-tree";

const NOW = Date.now();
const MINUTE = 60_000;

const RUN: TreeAgent = {
  id: "lead",
  name: "Orchestrator",
  model: "Claude Opus 5.5",
  task: "Launch the new pricing page by Friday",
  status: "done",
  cost: 0.32,
  started: NOW - 44 * MINUTE,
  ended: NOW - 31 * MINUTE,
  children: [
    {
      id: "research",
      name: "Researcher",
      model: "DeepSeek V4",
      task: "Compare the pricing of five competitors",
      status: "done",
      cost: 0.062,
      started: NOW - 43 * MINUTE,
      ended: NOW - 37 * MINUTE,
      children: [
        {
          id: "scrape",
          name: "Scraper",
          model: "Gemini 3.8 Flash",
          task: "Read the pricing pages of Linear, Notion and three more",
          status: "done",
          cost: 0.019,
          started: NOW - 42 * MINUTE,
          ended: NOW - 38 * MINUTE,
        },
        {
          id: "reviews",
          name: "Analyst",
          model: "DeepSeek V4",
          task: "Summarize 120 G2 reviews that mention price",
          status: "done",
          cost: 0.036,
          started: NOW - 41 * MINUTE,
          ended: NOW - 36 * MINUTE,
        },
      ],
    },
    {
      id: "copy",
      name: "Writer",
      model: "DeepSeek V4",
      task: "Write the copy for the three plans",
      status: "done",
      cost: 0.078,
      started: NOW - 43 * MINUTE,
      ended: NOW - 33 * MINUTE,
    },
    {
      id: "build",
      name: "Coder",
      model: "GPT-6 Sol",
      task: "Build the page and wire up checkout",
      status: "done",
      cost: 0.11,
      started: NOW - 42 * MINUTE,
      ended: NOW - 31 * MINUTE,
    },
  ],
};

export default defineComponent({
  name: "Example",
  setup() {
    const folded = shallowRef<string[]>([]);

    return () =>
      h(AgentTree, {
        title: "Pricing launch",
        root: RUN,
        collapsed: folded.value,
        onCollapsedChange: (next: string[]) => {
          folded.value = next;
        },
        renderCost: (amount: number) => `${Math.round(amount * 100)} credits`,
      });
  },
});
