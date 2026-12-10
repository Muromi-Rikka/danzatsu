import { defineComponent, h, shallowRef, watch } from "vue";
import {
  AgentStateMachine,
  type MachineState,
  type MachineTransition,
} from "@danzatsu/agent-ui-blocks-vue/agent-state-machine";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const LinearLogo = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "#5E6AD2", "aria-hidden": "true" }, [
    h("path", {
      d: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
    }),
  ]);

const NotionMark_INNER = [
  '<path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c',
  ".841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6",
  ".952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-",
  '.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"><',
  "/path>",
].join("");

const NotionLogo = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    style: { color: "var(--ui-asmc-strong, #000)" },
    innerHTML: NotionMark_INNER,
  });

const GitHubMark_INNER =
  '<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>';

const GitHubLogo = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    style: { color: "var(--ui-asmc-strong, #181717)" },
    innerHTML: GitHubMark_INNER,
  });

const SlackLogo = () =>
  h("svg", { viewBox: "0 0 49.883 49.877", fill: "none", "aria-hidden": "true" }, [
    h("g", { transform: "translate(0 0)" }, [
      h("path", {
        d: "M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z",
        fill: "#36C5F0",
      }),
      h("path", {
        d: "M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z",
        fill: "#36C5F0",
      }),
    ]),
    h("g", { transform: "translate(26.28 0)" }, [
      h("path", {
        d: "M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z",
        fill: "#2EB67D",
      }),
      h("path", {
        d: "M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z",
        fill: "#2EB67D",
      }),
    ]),
    h("g", { transform: "translate(0 26.28)" }, [
      h("path", {
        d: "M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z",
        fill: "#E01E5A",
      }),
      h("path", {
        d: "M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z",
        fill: "#E01E5A",
      }),
    ]),
    h("g", { transform: "translate(26.28 26.28)" }, [
      h("path", {
        d: "M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z",
        fill: "#ECB22E",
      }),
      h("path", {
        d: "M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z",
        fill: "#ECB22E",
      }),
    ]),
  ]);

const GitHubActionsLogo = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    style: { color: "var(--ui-asmc-strong, #181717)" },
    innerHTML: GitHubMark_INNER,
  });

const STATES: MachineState[] = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    col: 0,
    row: 0,
    description: "Works out the next step from the task and what it has found so far.",
    tools: [
      { name: "Linear – the task", logo: LinearLogo() },
      { name: "Notion – the runbook", logo: NotionLogo() },
    ],
  },
  {
    id: "mem",
    label: "Recalling memory",
    color: "#6366f1",
    col: 0,
    row: 1,
    description: "Looks up what it learned the last time it touched billing.",
    tools: [{ name: "Notion – notes from past runs", logo: NotionLogo() }],
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    col: 1,
    row: 0,
    description: "Runs search_code, read_file or the test suite – retries once on a timeout.",
    tools: [
      { name: "GitHub – search_code, read_file", logo: GitHubLogo() },
      { name: "Linear – related issues", logo: LinearLogo() },
      { name: "Slack – #billing", logo: SlackLogo() },
    ],
  },
  {
    id: "ask",
    label: "Waiting for you",
    kind: "waiting",
    color: "#e8a200",
    col: 1,
    row: 1,
    description: "Needs your OK before it changes billing code.",
    tools: [{ name: "Slack – asks you in a DM", logo: SlackLogo() }],
  },
  {
    id: "delegate",
    label: "Delegating",
    color: "#f97316",
    col: 1,
    row: 2,
    description: "Hands the search through old invoices to Scout and waits for its findings.",
    tools: [
      { name: "Scout – a sub-agent on Claude Sonnet", logo: h(ModelMark, { vendor: "claude" }) },
      { name: "GitHub – the repo it may read", logo: GitHubLogo() },
    ],
  },
  {
    id: "read",
    label: "Reading results",
    color: "#14b8a6",
    col: 2,
    row: 0,
    description: "Decides whether what came back is enough to go on.",
    tools: [
      { name: "GitHub – the matches", logo: GitHubLogo() },
      { name: "Notion – billing rules", logo: NotionLogo() },
    ],
  },
  {
    id: "tests",
    label: "Running tests",
    color: "#84cc16",
    col: 2,
    row: 1,
    description: "Runs the billing tests against the change.",
    tools: [{ name: "GitHub Actions – the test suite", logo: GitHubActionsLogo() }],
  },
  {
    id: "fix",
    label: "Fixing error",
    kind: "error",
    color: "#e5484d",
    col: 2,
    row: 2,
    description: "A test failed – reads the error and patches the change.",
    tools: [
      { name: "GitHub – the failing test", logo: GitHubLogo() },
      { name: "Linear – files a note", logo: LinearLogo() },
    ],
  },
  {
    id: "write",
    label: "Writing answer",
    color: "#ec4899",
    col: 3,
    row: 0,
    description: "Drafts the fix and the summary for the pull request.",
    tools: [
      { name: "GitHub – opens the pull request", logo: GitHubLogo() },
      { name: "Slack – posts the summary", logo: SlackLogo() },
    ],
  },
  {
    id: "done",
    label: "Done",
    kind: "final",
    color: "#1fa855",
    col: 3,
    row: 1,
  },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "mem", label: "recall" },
  { from: "mem", to: "plan", label: "found notes" },
  { from: "plan", to: "tool", label: "needs data" },
  {
    from: "tool",
    to: "tool",
    label: "timeout, retry",
    detail: "The test runner timed out after 30s – tried once more.",
  },
  { from: "tool", to: "read", label: "tool result" },
  {
    from: "read",
    to: "plan",
    label: "not enough",
    detail: "The first search found the caller, not the rounding itself.",
  },
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "plan", to: "delegate", label: "too big alone" },
  { from: "delegate", to: "read", label: "Scout reported" },
  { from: "read", to: "tests", label: "code changed" },
  {
    from: "tests",
    to: "fix",
    label: "failing",
    detail: "test_invoice_totals: expected 104.99, got 105.00",
  },
  { from: "fix", to: "tests", label: "patched" },
  { from: "tests", to: "write", label: "all green" },
  { from: "read", to: "write", label: "has the answer" },
  { from: "write", to: "done", label: "sent" },
];

const FLOW: [string, number][] = [
  ["plan", 2000],
  ["mem", 1600],
  ["plan", 1400],
  ["tool", 1600],
  ["read", 1600],
  ["plan", 1400],
  ["delegate", 2000],
  ["read", 1600],
  ["plan", 1400],
  ["ask", 3400],
  ["tool", 1400],
  ["tool", 1600],
  ["read", 1600],
  ["tests", 1800],
  ["fix", 1800],
  ["tests", 1600],
  ["write", 2200],
  ["done", 3800],
];

const STATE_TIME: Record<string, number> = {
  plan: 6000,
  mem: 3000,
  tool: 12000,
  read: 7000,
  ask: 41000,
  delegate: 38000,
  tests: 26000,
  fix: 9000,
  write: 12000,
  done: 0,
};

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const step = shallowRef(0);
    const fading = shallowRef(false);
    const stopped = shallowRef(false);

    watch(
      step,
      (value, _previous, onCleanup) => {
        if (stopped.value || bare) return;
        const hold = FLOW[value]?.[1];
        if (hold === undefined) return;
        const timer = window.setTimeout(() => {
          if (stopped.value) return;
          if (value < FLOW.length - 1) step.value = value + 1;
          else fading.value = true;
        }, hold);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true },
    );

    watch(
      fading,
      (value, _previous, onCleanup) => {
        if (!value || stopped.value) return;
        const timer = window.setTimeout(() => {
          if (stopped.value) return;
          step.value = 0;
          fading.value = false;
        }, 420);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true },
    );

    const freeze = () => {
      stopped.value = true;
    };

    return () => {
      const prefix = FLOW.slice(0, step.value + 1).map(([id]) => id);
      const states: MachineState[] = [];
      for (const base of STATES) {
        const occurrences = FLOW.filter(([id]) => id === base.id).length;
        const visits = prefix.filter((id) => id === base.id).length;
        states.push({
          ...base,
          visits,
          time: visits
            ? (visits * (STATE_TIME[base.id] ?? 0)) / Math.max(1, occurrences)
            : undefined,
        });
      }
      const transitions: MachineTransition[] = [];
      for (const transition of TRANSITIONS) {
        const count = prefix
          .slice(1)
          .filter((id, index) => prefix[index] === transition.from && id === transition.to).length;
        transitions.push({ ...transition, count });
      }
      const current = prefix[prefix.length - 1];

      return h(
        "div",
        {
          class: "asm-demo",
          "data-fading": fading.value ? "" : undefined,
          style: { opacity: fading.value ? 0 : 1, transition: "opacity 420ms" },
          onPointerdownCapture: freeze,
          onPointercancelCapture: freeze,
          onKeydownCapture: freeze,
        },
        [
          h(AgentStateMachine, {
            agent: {
              id: "atlas",
              name: "Atlas",
              model: "Claude Opus 5.5",
              logo: h(ModelMark, { vendor: "claude" }),
            },
            states,
            transitions,
            current,
            onApprove: () => {
              if (FLOW[step.value]?.[0] === "ask") step.value = step.value + 1;
            },
            onReject: () => {
              step.value = 0;
            },
          }),
        ],
      );
    };
  },
});
