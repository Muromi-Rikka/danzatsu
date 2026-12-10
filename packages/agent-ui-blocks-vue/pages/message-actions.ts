import { defineComponent, h, onMounted, onScopeDispose, shallowRef, watch } from "vue";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-vue/message-actions";
import "../../../packages/site/src/pages/message-actions.css";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

// The official demo's storyboard: one click every delay, ending in a reset that loops.
const STORY: Array<[number, string]> = [
  [700, ".ui-mac__btn--copy"],
  [1000, ".ui-mac__btn--down"],
  [700, ".ui-mac__chip:nth-of-type(2)"],
  [900, ".ui-mac__send"],
  [2600, ".ui-mac__btn--regenerate"],
  [2800, ".ui-mac__step[data-dir='prev']"],
  [2000, ".ui-mac__step[data-dir='next']"],
  [3000, ""],
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const round = shallowRef(0);
    const count = shallowRef(1);
    const version = shallowRef(0);
    const busy = shallowRef(false);
    const typed = shallowRef(false);
    const root = shallowRef<HTMLElement | null>(null);
    let stopped = false;
    const timers: number[] = [];
    let regenTimer: number | null = null;

    watch(count, () => {
      version.value = count.value - 1;
    });

    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
      if (regenTimer !== null) window.clearTimeout(regenTimer);
    });

    const start = (onCleanup?: (callback: () => void) => void): void => {
      const element = root.value;
      if (!element || bare) return;
      if (stopped) return;
      const scheduled = timers;
      const click = (selector: string) => () =>
        element.querySelector<HTMLElement>(selector)?.click();
      let step = 0;
      const next = (): void => {
        if (stopped || step >= STORY.length) return;
        const [delay, selector] = STORY[step]!;
        scheduled.push(
          window.setTimeout(() => {
            if (stopped) return;
            if (selector) click(selector)();
            else {
              count.value = 1;
              version.value = 0;
              round.value += 1;
            }
            step += 1;
            next();
          }, delay),
        );
      };
      next();
      onCleanup?.(() => {
        for (const timer of scheduled) window.clearTimeout(timer);
        scheduled.length = 0;
      });
    };

    onMounted(() => start());
    watch(round, (_value, _previous, onCleanup) => start(onCleanup), { flush: "post" });

    const stop = (event: Event): void => {
      if (!event.isTrusted) return;
      stopped = true;
      typed.value = true;
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const regenerate = (): void => {
      if (busy.value) return;
      busy.value = true;
      regenTimer = window.setTimeout(() => {
        regenTimer = null;
        busy.value = false;
        count.value = Math.min(VERSIONS.length, count.value + 1);
      }, 1000);
    };

    return () => {
      const text = VERSIONS[version.value] ?? "";
      if (bare) {
        // Bare mode (the capture gate) renders the component alone, in the exact state the
        // reference froze: quiet bar, no vote, the feedback row folded away.
        return h(MessageActions, {
          text: undefined,
          versions: count.value,
          version: version.value,
        });
      }
      return h(
        "div",
        {
          class: "mac-demo",
          ref: (node: unknown) => {
            root.value = node as HTMLElement | null;
          },
          onPointerenter: stop,
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onFocusCapture: stop,
        },
        [
          h("div", { class: "mac-demo__card", "data-ui-message": "" }, [
            h("div", { class: "mac-demo__body" }, [
              h("p", { class: "mac-demo__ask" }, [
                "Summarize the 2.4 release notes in one sentence.",
              ]),
              h("div", { class: "mac-demo__who" }, [
                h("span", { class: "mac-demo__dot", "aria-hidden": "true" }),
                "Sonnet 5.5",
              ]),
              h(
                "div",
                {
                  class: "mac-demo__answer",
                  "data-writing": busy.value ? "" : undefined,
                },
                [h(MessageText, { version: version.value }, { default: () => text })],
              ),
            ]),
            h("div", { class: "mac-demo__foot" }, [
              h(MessageActions, {
                key: round.value,
                text: typed.value ? text : undefined,
                versions: count.value,
                version: version.value,
                onVersionChange: (next: number) => {
                  version.value = next;
                },
                onRegenerate: regenerate,
                regenerating: busy.value,
              }),
            ]),
          ]),
        ],
      );
    };
  },
});
