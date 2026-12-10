/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { For, createEffect, createSignal } from "solid-js";
import { ModelUsage, type UsageCompany } from "@danzatsu/agent-ui-blocks-solid/model-usage";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";
import "../../../packages/site/src/pages/model-usage.css";

const RATE: Record<string, number> = {
  opus: 15,
  sonnet: 3,
  haiku: 0.8,
  gpt: 10,
  mini: 0.6,
  pro: 30,
  gpro: 7,
  flash: 0.4,
  grok: 6,
  fast: 0.5,
  ds4: 12,
  dsflash: 3,
  qwmax: 11,
  qwflash: 2,
  k3: 12,
  k25: 4,
  llama405: 1,
  llama8: 0.2,
};

const usage = (id: string, tokens: number) => ({
  tokens,
  cost: (tokens / 1e6) * RATE[id]!,
  requests: Math.round(tokens / 2600),
});

const model = (id: string, name: string, tokens: number, shares: Record<string, number>) => ({
  id,
  name,
  usage: usage(id, tokens),
  tasks: Object.fromEntries(
    Object.entries(shares).map(([kind, share]) => [kind, usage(id, Math.round(tokens * share))]),
  ),
});

const COMPANIES: UsageCompany[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    logo: slot(() => <ModelMark vendor="claude" />),
    models: [
      model("opus", "Claude Opus 5.5", 1240000, {
        analyze: 0.3,
        code: 0.4,
        test: 0.15,
        search: 0.15,
      }),
      model("sonnet", "Claude Sonnet 5.5", 2180000, {
        code: 0.5,
        test: 0.2,
        search: 0.2,
        analyze: 0.1,
      }),
      model("haiku", "Claude Haiku 5.5", 640000, { search: 0.6, analyze: 0.4 }),
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    logo: slot(() => <ModelMark vendor="openai" />),
    models: [
      model("gpt", "GPT-5.5", 1520000, { code: 0.35, analyze: 0.35, search: 0.3 }),
      model("mini", "GPT-5.5 mini", 930000, { search: 0.7, test: 0.3 }),
      model("pro", "GPT-5.5 Pro", 310000, { analyze: 0.7, code: 0.3 }),
    ],
  },
  {
    id: "google",
    name: "Google",
    logo: slot(() => <ModelMark vendor="gemini" />),
    models: [
      model("gpro", "Gemini 3 Pro", 820000, { analyze: 0.6, search: 0.4 }),
      model("flash", "Gemini 3.8 Flash", 1160000, { search: 0.8, test: 0.2 }),
    ],
  },
  {
    id: "xai",
    name: "xAI",
    logo: slot(() => <ModelMark vendor="grok" />),
    models: [
      model("grok", "Grok 5", 540000, { analyze: 0.5, search: 0.5 }),
      model("fast", "Grok 5 Fast", 420000, { search: 0.6, test: 0.4 }),
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    logo: slot(() => <ModelMark vendor="deepseek" />),
    models: [
      model("ds4", "DeepSeek V4", 860000, { analyze: 0.4, code: 0.35, test: 0.15, search: 0.1 }),
      model("dsflash", "DeepSeek V4 Flash", 1240000, { code: 0.3, test: 0.3, search: 0.4 }),
    ],
  },
  {
    id: "alibaba",
    name: "Alibaba Cloud",
    logo: slot(() => <ModelMark vendor="qwen" />),
    models: [
      model("qwmax", "Qwen 4 Max", 720000, { analyze: 0.35, code: 0.4, search: 0.25 }),
      model("qwflash", "Qwen 4 Flash", 1050000, { search: 0.5, test: 0.3, code: 0.2 }),
    ],
  },
  {
    id: "moonshot",
    name: "Moonshot",
    logo: slot(() => <ModelMark vendor="kimi" />),
    models: [
      model("k3", "Kimi K3", 640000, { analyze: 0.45, search: 0.35, code: 0.2 }),
      model("k25", "Kimi K2.5", 480000, { code: 0.4, test: 0.3, analyze: 0.3 }),
    ],
  },
  {
    id: "meta",
    name: "Meta",
    logo: slot(() => <ModelMark vendor="llama" />),
    models: [
      model("llama405", "Llama 5 405B", 420000, { analyze: 0.4, code: 0.3, test: 0.3 }),
      model("llama8", "Llama 5 8B", 780000, { search: 0.6, test: 0.4 }),
    ],
  },
];

const PREVIOUS = { tokens: 7050000, cost: 61.2, requests: 2810 };
const CYCLE = 14000;

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [round, setRound] = createSignal(0);
  const [fading, setFading] = createSignal(false);
  let hovered = false;
  let root: HTMLDivElement | undefined;
  let timers: number[] = [];

  // the storyboard reschedules itself through `timers`, all cleared on unmount.
  createEffect(
    () => round(),
    () => {
      if (bare) return undefined;
      const schedule = (): void => {
        if (hovered || root?.contains(document.activeElement)) {
          timers.push(window.setTimeout(schedule, 500));
          return;
        }
        setFading(true);
        timers.push(
          window.setTimeout(() => {
            setFading(false);
            setRound((value) => value + 1);
          }, 400),
        );
      };
      timers.push(window.setTimeout(schedule, CYCLE));
      return () => {
        for (const timer of timers) window.clearTimeout(timer);
        timers = [];
      };
    },
  );

  if (bare) {
    return <ModelUsage companies={COMPANIES} previous={PREVIOUS} />;
  }
  return (
    <div
      ref={(node) => (root = node)}
      class="mu-demo"
      data-fading={fading() ? "" : undefined}
      onPointerEnter={() => (hovered = true)}
      onPointerLeave={() => (hovered = false)}
    >
      <For each={[round()]}>{() => <ModelUsage companies={COMPANIES} previous={PREVIOUS} />}</For>
    </div>
  );
}
