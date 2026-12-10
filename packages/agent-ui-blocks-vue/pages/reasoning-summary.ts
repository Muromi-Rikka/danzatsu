import { defineComponent, h, onScopeDispose, ref } from "vue";
import {
  ReasoningSummary,
  type ReasonModel,
  type ReasonSource,
  type ReasonStep,
} from "@danzatsu/agent-ui-blocks-vue/reasoning-summary";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

function github() {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "currentColor",
      "aria-hidden": "true",
      style: { color: "var(--ui-rsc-strong, #181717)" },
    },
    [
      h("path", {
        d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
      }),
    ],
  );
}

function notion() {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "currentColor",
      "aria-hidden": "true",
      style: { color: "var(--ui-rsc-strong, #000)" },
    },
    [
      h("path", {
        d: "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
      }),
    ],
  );
}

function linear() {
  return h("svg", { viewBox: "0 0 24 24", fill: "#5E6AD2", "aria-hidden": "true" }, [
    h("path", {
      d: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
    }),
  ]);
}

function figma() {
  return h("svg", { viewBox: "0 0 38 57", "aria-hidden": "true" }, [
    h("path", {
      d: "M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z",
      fill: "#1ABCFE",
    }),
    h("path", {
      d: "M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z",
      fill: "#0ACF83",
    }),
    h("path", {
      d: "M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z",
      fill: "#FF7262",
    }),
    h("path", {
      d: "M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z",
      fill: "#F24E1E",
    }),
    h("path", {
      d: "M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z",
      fill: "#A259FF",
    }),
  ]);
}

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", model: "opus", ms: 1800 },
  {
    id: "s2",
    kind: "search",
    label: "Searched GitHub issues for 429 errors",
    model: "qwen",
    ms: 1500,
  },
  {
    id: "s3",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "kimi",
    ms: 2200,
  },
  { id: "s4", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
  { id: "s5", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 2600 },
  { id: "s6", kind: "test", label: "Checked it stays under the limit", model: "gpt", ms: 1100 },
];

const models = (): ReasonModel[] => [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    logo: h(ModelMark, { vendor: "claude" }),
    effort: "medium",
    role: "Researching",
    provider: "Anthropic",
    tokens: { input: 18_400, output: 2_100 },
    cost: 0.06,
    note: "Picked for long docs and issue threads",
  },
  {
    id: "qwen",
    name: "Qwen 4 Max",
    logo: h(ModelMark, { vendor: "qwen" }),
    effort: "medium",
    role: "Researching",
    provider: "Alibaba Cloud",
    tokens: { input: 12_800, output: 1_600 },
    cost: 0.04,
    note: "Reads the issue threads in Chinese and English",
  },
  {
    id: "kimi",
    name: "Kimi K3",
    logo: h(ModelMark, { vendor: "kimi" }),
    effort: "high",
    role: "Analyzing",
    provider: "Moonshot",
    tokens: { input: 9_600, output: 1_200 },
    cost: 0.03,
    note: "Picked for comparing numbers across sources",
  },
  {
    id: "gpt",
    name: "GPT-5.5",
    logo: h(ModelMark, { vendor: "openai" }),
    effort: "max",
    role: "Solving",
    provider: "OpenAI",
    tokens: { input: 24_100, output: 3_900 },
    cost: 0.09,
    note: "Picked for writing and running code",
  },
];

const sources = (): ReasonSource[] => [
  { id: "gh", name: "GitHub", detail: "11 issues · 3 PRs", logo: github() },
  { id: "no", name: "Notion", detail: "API limits", logo: notion() },
  { id: "li", name: "Linear", detail: "6 tickets", logo: linear() },
  { id: "fi", name: "Figma", detail: "Rate limit banner", logo: figma() },
];

const HOLD = 4_500;
const FADE = 400;
const RETRY = 500;

/** The live demo starts with two steps and marks the newest one as still running. */
const reveal = (visible: number): ReasonStep[] => {
  const shown = Math.min(visible, STEPS.length);
  return STEPS.slice(0, shown).map((step, index) => {
    const next: ReasonStep = { id: step.id, kind: step.kind, label: step.label };
    if (step.model !== undefined) next.model = step.model;
    if (index === shown - 1 && visible <= STEPS.length) next.running = true;
    else if (step.ms !== undefined) next.ms = step.ms;
    return next;
  });
};

const SEED_STEPS = reveal(2);

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare = new URLSearchParams(location.search).get("bare") === "1";
    const visible = ref(2);
    const fading = ref(false);
    const inside = ref(false);
    const stopped = ref(false);
    let host: HTMLElement | null = null;

    let revealTimer = 0;
    let ending = 0;

    const clearTimers = () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(ending);
    };

    const run = () => {
      clearTimers();
      if (bare || stopped.value) return;
      let retrying = false;

      const finish = () => {
        ending = window.setTimeout(
          () => {
            if (stopped.value) return;
            if (inside.value || (host?.contains(document.activeElement) ?? false)) {
              retrying = true;
              finish();
              return;
            }
            fading.value = true;
            ending = window.setTimeout(() => {
              if (stopped.value) return;
              visible.value = 2;
              fading.value = false;
              run();
            }, FADE);
          },
          retrying ? RETRY : HOLD,
        );
      };

      const advance = (shown: number, delay: number) => {
        revealTimer = window.setTimeout(() => {
          if (stopped.value) return;
          visible.value = shown + 1;
          if (shown + 1 <= STEPS.length) advance(shown + 1, STEPS[shown]?.ms ?? 0);
          else finish();
        }, delay);
      };

      advance(2, STEPS[1]?.ms ?? 0);
    };

    run();
    onScopeDispose(clearTimers);

    return () =>
      h(
        "div",
        {
          ref: (node) => {
            host = node as HTMLElement | null;
          },
          "data-fading": fading.value ? "" : undefined,
          onPointerEnter: () => {
            inside.value = true;
          },
          onPointerLeave: () => {
            inside.value = false;
          },
          onPointerdownCapture: () => {
            stopped.value = true;
          },
          onKeydownCapture: () => {
            stopped.value = true;
          },
        },
        [
          h(ReasoningSummary, {
            steps: bare ? SEED_STEPS : reveal(visible.value),
            models: models(),
            sources: sources(),
            sourceCount: 24,
            running: !bare && visible.value <= STEPS.length,
            estimate: 11_000,
          }),
        ],
      );
  },
});
