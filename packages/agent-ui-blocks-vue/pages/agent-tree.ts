import { computed, defineComponent, h, shallowRef, watch } from "vue";
import {
  AgentTree,
  type TreeAgent,
  type TreeResolveAction,
} from "@danzatsu/agent-ui-blocks-vue/agent-tree";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const HORIZON = 16;
const LOOP = 18.5;
const SCALE = 8;
const TICK_MS = 100;
const FOLD_FROM = 9;
const FOLD_TO = HORIZON;

const notionTool = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-agtc-strong, var(--ui-agt-ink, #000))" },
  innerHTML: `
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"></path>
  `,
});

const slackTool = h("svg", {
  viewBox: "0 0 49.883 49.877",
  fill: "none",
  "aria-hidden": "true",
  innerHTML: `
    <g transform="translate(0 0)">
      <path
        d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
        fill="#36C5F0"
      ></path>
      <path
        d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
        fill="#36C5F0"
      ></path>
    </g>
    <g transform="translate(26.28 0)">
      <path
        d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
        fill="#2EB67D"
      ></path>
      <path
        d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
        fill="#2EB67D"
      ></path>
    </g>
    <g transform="translate(0 26.28)">
      <path
        d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
        fill="#E01E5A"
      ></path>
      <path
        d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
        fill="#E01E5A"
      ></path>
    </g>
    <g transform="translate(26.28 26.28)">
      <path
        d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
        fill="#ECB22E"
      ></path>
      <path
        d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
        fill="#ECB22E"
      ></path>
    </g>
  `,
});

const githubTool = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-agtc-strong, var(--ui-agt-ink, #181717))" },
  innerHTML: `
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>
  `,
});

const figmaTool = h("svg", {
  viewBox: "0 0 38 57",
  "aria-hidden": "true",
  innerHTML: `
    <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE"></path>
    <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83"></path>
    <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262"></path>
    <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E"></path>
    <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF"></path>
  `,
});

const zapierTool = h("svg", {
  viewBox: "0 0 24 24",
  fill: "#FF7A59",
  "aria-hidden": "true",
  innerHTML: `
    <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"></path>
  `,
});

const stripeTool = h("svg", {
  viewBox: "0 0 24 24",
  "aria-hidden": "true",
  innerHTML: `
    <rect width="24" height="24" rx="6" fill="#635BFF"></rect>
    <path
      fill="#fff"
      transform="translate(5 5) scale(0.5833)"
      d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
    ></path>
  `,
});

interface StoryAgent {
  id: string;
  parent?: string;
  name: string;
  model: string;
  avatar: unknown;
  tools: unknown[];
  task: string;
  at: number;
  end: number;
  outcome: "done" | "failed";
  wait?: [number, number];
  ask?: string;
  error?: string;
  rate: number;
}

const LEAD: StoryAgent = {
  id: "lead",
  name: "Orchestrator",
  model: "Claude Opus 5.5",
  avatar: h(ModelMark, { vendor: "claude" }),
  tools: [slackTool, notionTool, githubTool],
  task: "Launch the new pricing page by Friday",
  at: 0,
  end: 12.6,
  outcome: "done",
  rate: 0.011,
};

const STORY: StoryAgent[] = [
  LEAD,
  {
    id: "research",
    parent: "lead",
    name: "Researcher",
    model: "DeepSeek V4",
    avatar: h(ModelMark, { vendor: "deepseek" }),
    tools: [notionTool, slackTool],
    task: "Compare the pricing of five competitors",
    at: 0.8,
    end: 6.4,
    outcome: "done",
    rate: 0.004,
  },
  {
    id: "scrape",
    parent: "research",
    name: "Scraper",
    model: "Gemini 3.8 Flash",
    avatar: h(ModelMark, { vendor: "gemini" }),
    tools: [notionTool],
    task: "Read the pricing pages of Linear, Notion and three more",
    at: 1.8,
    end: 4.6,
    outcome: "done",
    rate: 0.0012,
  },
  {
    id: "reviews",
    parent: "research",
    name: "Analyst",
    model: "DeepSeek V4",
    avatar: h(ModelMark, { vendor: "deepseek" }),
    tools: [zapierTool, notionTool],
    task: "Summarize 120 G2 reviews that mention price",
    at: 2.6,
    end: 6,
    outcome: "done",
    rate: 0.003,
  },
  {
    id: "copy",
    parent: "lead",
    name: "Writer",
    model: "DeepSeek V4",
    avatar: h(ModelMark, { vendor: "deepseek" }),
    tools: [notionTool, figmaTool],
    task: "Write the copy for the three plans",
    at: 1.4,
    end: 10,
    outcome: "done",
    wait: [5.6, 7.4],
    ask: "Formal or friendly for the plan names? Both drafts are in Notion.",
    rate: 0.0035,
  },
  {
    id: "build",
    parent: "lead",
    name: "Coder",
    model: "GPT-6 Sol",
    avatar: h(ModelMark, { vendor: "openai" }),
    tools: [githubTool, stripeTool, figmaTool],
    task: "Build the page and wire up checkout",
    at: 2,
    end: 12,
    outcome: "done",
    rate: 0.006,
  },
  {
    id: "tests",
    parent: "build",
    name: "Tester",
    model: "Qwen 4 Flash",
    avatar: h(ModelMark, { vendor: "qwen" }),
    tools: [githubTool],
    task: "Write and run the checkout tests",
    at: 3.6,
    end: 7,
    outcome: "failed",
    error: "2 of 14 checkout tests fail – coupon codes aren't applied",
    rate: 0.0016,
  },
  {
    id: "retry",
    parent: "build",
    name: "Tester",
    model: "Qwen 4 Flash",
    avatar: h(ModelMark, { vendor: "qwen" }),
    tools: [githubTool, stripeTool],
    task: "Fix the coupon test and run all again",
    at: 7.6,
    end: 10.8,
    outcome: "done",
    rate: 0.0016,
  },
];

function agentAt(
  item: StoryAgent,
  elapsed: number,
  base: number,
  resolved: Record<string, TreeResolveAction>,
): TreeAgent {
  let status: TreeAgent["status"] = elapsed >= item.end ? item.outcome : "running";
  if (item.wait && elapsed >= item.wait[0] && elapsed < item.wait[1]) status = "waiting";
  if (status === "waiting" && resolved[item.id]) status = "running";
  if (status === "failed" && resolved[item.id]) status = "stopped";

  const waited = item.wait ? Math.max(0, Math.min(elapsed, item.wait[1]) - item.wait[0]) : 0;
  const spent = Math.max(0, Math.min(elapsed, item.end) - item.at - waited);
  const started = base + item.at * 1000 * SCALE;
  const ended = elapsed >= item.end ? base + item.end * 1000 * SCALE : undefined;
  const children = STORY.filter((child) => child.parent === item.id && elapsed >= child.at).map(
    (child) => agentAt(child, elapsed, base, resolved),
  );

  return {
    id: item.id,
    name: item.name,
    model: item.model,
    avatar: item.avatar,
    tools: item.tools,
    task: item.task,
    ask: item.ask,
    error: item.error,
    status,
    cost: spent * item.rate * SCALE,
    started,
    ended,
    children,
  } as TreeAgent;
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const base = Date.now();
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const elapsed = shallowRef(bare ? 0.4 : 0);
    const collapsed = shallowRef<string[]>([]);
    const resolved = shallowRef<Record<string, TreeResolveAction>>({});
    const frozen = shallowRef(false);
    let origin = 0;
    let last = elapsed.value;
    let stopped = false;

    const stop = () => {
      stopped = true;
      frozen.value = true;
    };

    watch(
      [() => bare, frozen],
      () => {
        if (bare || frozen.value) return;
        origin = performance.now() - last * 1000;
        const id = window.setInterval(() => {
          if (stopped) return;
          const next = ((performance.now() - origin) / 1000) % LOOP;
          if (next < last) {
            resolved.value = {};
            collapsed.value = [];
          }
          last = next;
          elapsed.value = next;
          collapsed.value = next >= FOLD_FROM && next < FOLD_TO ? ["research"] : [];
        }, TICK_MS);
        return () => window.clearInterval(id);
      },
      { immediate: true, flush: "post" },
    );

    const root = computed(() =>
      agentAt(LEAD, Math.min(elapsed.value, HORIZON), base, resolved.value),
    );

    return () =>
      h(
        "div",
        {
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onPointercancelCapture: stop,
        },
        [
          h(AgentTree, {
            root: root.value,
            collapsed: collapsed.value,
            onCollapsedChange: (next: string[]) => {
              stop();
              collapsed.value = next;
            },
            onResolve: (agent: TreeAgent, action: TreeResolveAction) => {
              stop();
              resolved.value = { ...resolved.value, [agent.id]: action };
            },
            now: base + Math.min(elapsed.value, HORIZON) * 1000 * SCALE,
          }),
        ],
      );
  },
});
