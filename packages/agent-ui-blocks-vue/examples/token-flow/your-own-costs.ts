import { defineComponent, h, shallowRef, type VNode } from "vue";
import {
  TokenFlow,
  type TokenModel,
  type TokenOutcome,
  type TokenSource,
  type TokenUnit,
} from "@danzatsu/agent-ui-blocks-vue/token-flow";

const mark = (color: string): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "8", fill: color }),
  ]);

const SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "tools", label: "Tool results", kind: "tool" },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
];

const MODELS: TokenModel[] = [
  { id: "sonnet", label: "Mistral Large 3", logo: mark("#D97757"), price: 6 },
  { id: "gpt", label: "Kimi K3", logo: mark("#10A37F"), price: 5 },
  { id: "flash", label: "Gemini 3.8 Flash", logo: mark("#4285F4"), price: 0.6 },
];

const OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "waste", label: "Cancelled", tone: "wasted" },
];

const LINKS = [
  { from: "system", to: "sonnet", tokens: 9000 },
  { from: "system", to: "gpt", tokens: 3000 },
  { from: "tools", to: "sonnet", tokens: 104_000 },
  { from: "tools", to: "gpt", tokens: 31_200, cost: 0.19 },
  { from: "files", to: "flash", tokens: 34_000 },
  { from: "sonnet", to: "done", tokens: 159_000 },
  { from: "gpt", to: "done", tokens: 31_200, cost: 0.19 },
  { from: "gpt", to: "waste", tokens: 9000 },
  { from: "flash", to: "done", tokens: 56_600 },
];

export default defineComponent({
  name: "Example",
  setup() {
    const unit = shallowRef<TokenUnit>("tokens");

    return () =>
      h(TokenFlow, {
        title: "Your own costs",
        height: 449,
        unit: unit.value,
        onUnitChange: (next: TokenUnit) => {
          unit.value = next;
        },
        sources: SOURCES,
        models: MODELS,
        outcomes: OUTCOMES,
        links: LINKS,
        previous: { tokens: 212_000, cost: 1.04 },
      });
  },
});
