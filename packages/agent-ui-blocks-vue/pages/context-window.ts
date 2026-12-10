import { defineComponent, h, onScopeDispose, ref } from "vue";
import { ContextWindow, type ContextPart } from "@danzatsu/agent-ui-blocks-vue/context-window";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const PARTS: ContextPart[] = [
  { id: "system", label: "System prompt", tokens: 4200, locked: true },
  { id: "tools", label: "Tools", tokens: 12_800 },
  {
    id: "files",
    label: "Files",
    items: [
      { id: "schema", label: "schema.prisma", tokens: 9400 },
      { id: "billing", label: "billing.ts", tokens: 21_300 },
      { id: "notes", label: "meeting-notes.md", tokens: 15_400 },
    ],
  },
  { id: "chat", label: "Conversation", tokens: 108_600, compact: 0.28 },
  { id: "memory", label: "Memory", tokens: 3900 },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const round = ref(0);
    const host = ref<HTMLDivElement | null>(null);
    const stopped = ref(false);
    const timers: number[] = [];

    const restart = () => {
      round.value += 1;
    };

    const click = (selector: string) => {
      const element = host.value?.querySelector<HTMLElement>(selector);
      element?.click();
    };

    const beats: Array<[number, () => void]> = [
      [3200, () => click(".ui-cwc__main[aria-expanded='false']")],
      [1300, () => click(".ui-cwc__remove")],
      [1500, () => click(".ui-cwc__compact")],
      [4200, () => click(".ui-cwc__main[aria-expanded='true']")],
      [1600, restart],
    ];
    let step = 0;
    const next = () => {
      if (stopped.value || step >= beats.length) return;
      const [delay, action] = beats[step]!;
      timers.push(
        window.setTimeout(() => {
          if (stopped.value) return;
          action();
          step += 1;
          next();
        }, delay),
      );
    };
    next();
    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    return () =>
      h(
        "div",
        {
          ref: host,
          onPointerdownCapture: () => {
            stopped.value = true;
          },
          onPointercancelCapture: () => {
            stopped.value = true;
          },
          onKeydownCapture: () => {
            stopped.value = true;
          },
        },
        [
          h(ContextWindow, {
            key: round.value,
            parts: PARTS,
            limit: 200_000,
            model: "claude-sonnet-5-5",
            modelIcon: h(ModelMark, { vendor: "claude" }) as never,
            action: { label: "New chat", onClick: restart },
          }),
        ],
      );
  },
});
