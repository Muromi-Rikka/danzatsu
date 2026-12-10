import { defineComponent, h, ref } from "vue";
import {
  TraceWaterfall,
  type TraceSpan,
  type TraceSpanKind,
} from "@danzatsu/agent-ui-blocks-vue/trace-waterfall";

interface Raw {
  id: string;
  parent?: string;
  name: string;
  kind: TraceSpanKind;
  at: number;
  end: number;
  detail?: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  input: string;
  output: string;
  fails?: boolean;
  error?: string;
}

const RAW: Raw[] = [
  {
    id: "root",
    name: "Orchestrator",
    kind: "agent",
    at: 0,
    end: 13_600,
    model: "Claude Opus 5.5",
    input: "Launch the new pricing page by Friday",
    output: "Pricing page is live behind a flag – PR #482 open",
  },
  {
    id: "plan",
    parent: "root",
    name: "Plan the launch",
    kind: "llm",
    at: 150,
    end: 1_300,
    model: "Claude Opus 5.5",
    tokensIn: 3_240,
    tokensOut: 880,
    cost: 0.115,
    input: "Split the launch into research, copy and build",
    output: "3 sub-agents: Researcher, Writer, Coder",
  },
  {
    id: "research",
    parent: "root",
    name: "Researcher",
    kind: "subagent",
    at: 1_350,
    end: 6_300,
    model: "DeepSeek V4",
    input: "Compare the pricing of five competitors",
    output: "Most charge per seat; two have a free tier",
  },
  {
    id: "writer",
    parent: "root",
    name: "Writer",
    kind: "subagent",
    at: 1_900,
    end: 8_100,
    model: "DeepSeek V4",
    input: "Write the copy for the three plans",
    output: "Copy for Free, Pro and Team – saved in Notion",
  },
  {
    id: "draft",
    parent: "writer",
    name: "Draft plan copy",
    kind: "llm",
    at: 3_000,
    end: 6_900,
    model: "DeepSeek V4",
    tokensIn: 9_800,
    tokensOut: 4_100,
    cost: 0.091,
    input: "Voice guide, research summary, 3 frames",
    output: "Free: Start for free · Pro: For growing teams",
  },
  {
    id: "coder",
    parent: "root",
    name: "Coder",
    kind: "subagent",
    at: 2_600,
    end: 12_400,
    model: "GPT-6 Sol",
    input: "Build the page and wire up checkout",
    output: "PR #482 – pricing page and checkout tests green",
  },
  {
    id: "tests",
    parent: "coder",
    name: "Run checkout tests",
    kind: "tool",
    at: 7_100,
    end: 8_500,
    detail: "GitHub",
    fails: true,
    input: "pnpm test checkout",
    output: "12 passed, 2 failed",
    error: "2 of 14 checkout tests fail – coupons aren't applied",
  },
  {
    id: "crm",
    parent: "root",
    name: "Update plans",
    kind: "tool",
    at: 12_450,
    end: 13_000,
    detail: "HubSpot",
    input: "Products: Free, Pro, Team",
    output: "3 products updated",
  },
];

function build(position: number): TraceSpan {
  const make = (node: Raw): TraceSpan => {
    const done = position >= node.end;
    const children = RAW.filter((child) => child.parent === node.id && position >= child.at);
    return {
      id: node.id,
      name: node.name,
      kind: node.kind,
      status: done ? (node.fails ? "failed" : "done") : "running",
      start: node.at,
      end: done ? node.end : undefined,
      detail: node.detail,
      model: node.model,
      tokensIn: node.tokensIn,
      tokensOut: node.tokensOut,
      cost: node.cost,
      input: node.input,
      output: done ? node.output : undefined,
      error: done ? node.error : undefined,
      children: children.length > 0 ? children.map(make) : undefined,
    };
  };
  const root = RAW[0];
  if (root === undefined) throw new Error("trace example needs a root span");
  return make(root);
}

const TARGETS = [
  { id: "plan", label: "Plan the launch" },
  { id: "draft", label: "Draft plan copy" },
  { id: "tests", label: "Checkout tests" },
];

/** `openId` and `onOpenChange` let a control outside the waterfall drive the popover. */
export default defineComponent({
  name: "Example",
  setup() {
    const open = ref<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "720px" } }, [
        h(
          "div",
          { style: { display: "flex", flexWrap: "wrap", gap: "8px" } },
          TARGETS.map((target) =>
            h(
              "button",
              {
                key: target.id,
                type: "button",
                onClick: () => {
                  open.value = target.id;
                },
              },
              target.label,
            ),
          ),
        ),
        h(TraceWaterfall, {
          root: build(13_600),
          openId: open.value === null ? undefined : open.value,
          onOpenChange: (id: string | null) => {
            open.value = id;
          },
        }),
      ]);
  },
});
