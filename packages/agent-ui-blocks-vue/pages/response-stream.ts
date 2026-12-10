import { defineComponent, h, onUnmounted, shallowRef, watch } from "vue";
import {
  ResponseStream,
  type ResponseBend,
  type ResponseStatus,
  type ResponseSteer,
} from "@danzatsu/agent-ui-blocks-vue/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. ";
const REST =
  "In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week. I'll draft the rollout checklist next.";
const ASK = "How should we roll out the new billing page?";
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";
const BEND_AT = 274;
const BEND_NOTE = "Keep it shorter";
const QUEUED = {
  id: "q1",
  text: "Then draft the email to the finance team",
  kind: "queued",
} as const;
const STEER = { id: "s1", text: BEND_NOTE, kind: "steer" } as const;

const WORDS = (FIRST + REST).match(/\S+\s*/g) ?? [];
const FIRST_WORDS = FIRST.match(/\S+\s*/g) ?? [];
const STOP_AT = Math.round(WORDS.length * 0.4);
const STEER_AT = Math.round(FIRST_WORDS.length * 0.78);
const ENQUEUE_AT = FIRST_WORDS.length + 6;
const FAIL_AT = Math.round(WORDS.length * 0.86);

interface Seen {
  stop?: boolean;
  steer?: boolean;
  bend?: boolean;
  queue?: boolean;
  fail?: boolean;
}

interface Story {
  pos: number;
  status: ResponseStatus;
  error?: string;
  steer: ResponseSteer[];
  bends: ResponseBend[];
  hidden: boolean;
  seen: Seen;
}

function initial(pos = 0): Story {
  return { pos, status: "streaming", steer: [], bends: [], hidden: false, seen: {} };
}

function later(bag: number[], run: () => void, ms: number) {
  bag.push(window.setTimeout(run, ms));
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const story = shallowRef<Story>(initial(bare ? 2 : 0));
    let auto = true;
    const timers: number[] = [];

    function publish(next: Story) {
      story.value = next;
    }

    watch(
      () => story.value,
      (current, _previous, onCleanup) => {
        if (bare || !auto || current.status !== "streaming" || current.hidden) return;
        const timer = window.setTimeout(
          () => {
            if (!auto) return;
            const prev = story.value;
            if (prev.status !== "streaming" || prev.hidden) return;
            const pos = Math.min(WORDS.length, prev.pos + 1);
            const seen = Object.assign({}, prev.seen);
            let next: Story = Object.assign({}, prev, { pos, seen });

            if (pos >= STOP_AT && !seen.stop) {
              seen.stop = true;
              next = Object.assign({}, prev, {
                pos,
                seen: Object.assign({}, seen),
                status: "stopped",
              });
              later(
                timers,
                () => {
                  if (!auto) return;
                  const now = story.value;
                  if (now.status !== "stopped" || now.hidden) return;
                  publish(Object.assign({}, now, { status: "streaming" }));
                },
                1900,
              );
            } else if (pos >= STEER_AT && !seen.steer) {
              seen.steer = true;
              next = Object.assign({}, prev, {
                pos,
                seen: Object.assign({}, seen),
                steer: [...prev.steer, STEER],
              });
              later(
                timers,
                () => {
                  if (!auto) return;
                  const now = story.value;
                  publish(
                    Object.assign({}, now, {
                      steer: now.steer.filter((chip) => chip.id !== STEER.id),
                    }),
                  );
                },
                900,
              );
            } else if (pos >= FIRST_WORDS.length && !seen.bend) {
              seen.bend = true;
              next = Object.assign({}, prev, {
                pos,
                seen: Object.assign({}, seen),
                bends: [{ at: BEND_AT, text: BEND_NOTE }],
              });
            } else if (pos >= ENQUEUE_AT && !seen.queue) {
              seen.queue = true;
              next = Object.assign({}, prev, {
                pos,
                seen: Object.assign({}, seen),
                steer: [...prev.steer, QUEUED],
              });
            } else if (pos >= FAIL_AT && !seen.fail) {
              seen.fail = true;
              next = Object.assign({}, prev, {
                pos,
                seen: Object.assign({}, seen),
                status: "failed",
                error: ERROR,
              });
              later(
                timers,
                () => {
                  if (!auto) return;
                  const now = story.value;
                  if (now.status !== "failed") return;
                  publish(Object.assign({}, now, { status: "streaming", error: undefined }));
                },
                2600,
              );
            } else if (pos >= WORDS.length) {
              next = Object.assign({}, prev, { pos, seen, status: "done" });
              later(
                timers,
                () => {
                  if (!auto) return;
                  publish(initial(0));
                },
                5200,
              );
            }

            publish(next);
          },
          70 + Math.random() * 40,
        );
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    onUnmounted(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    function stopAutoplay(event: Event) {
      if (!auto || !event.isTrusted) return;
      auto = false;
      for (const timer of timers) window.clearTimeout(timer);
    }

    function patch(value: Partial<Story>) {
      publish(Object.assign({}, story.value, value));
    }

    return () =>
      h(
        "div",
        { class: "rstr-demo", onPointerdownCapture: stopAutoplay, onKeydownCapture: stopAutoplay },
        [
          h("p", { class: "rstr-demo__ask", dir: "auto" }, ASK),
          story.value.hidden
            ? h("p", { class: "rstr-demo__gone" }, "Answer dismissed")
            : h(ResponseStream, {
                text: WORDS.slice(0, story.value.pos).join(""),
                status: story.value.status,
                error: story.value.error,
                steer: story.value.steer,
                bends: story.value.bends,
                agent: { id: "atlas", name: "Atlas" },
                meta: { tokens: 182, ms: 6400 },
                onStop: () => patch({ status: "stopped" }),
                onContinue: () => patch({ status: "streaming" }),
                onRetry: () => patch({ status: "streaming", error: undefined }),
                onDismiss: () => patch({ hidden: true }),
                onRemoveSteer: (id: string) =>
                  patch({ steer: story.value.steer.filter((chip) => chip.id !== id) }),
                onRegenerate: () => publish(initial(0)),
              }),
        ],
      );
  },
});
