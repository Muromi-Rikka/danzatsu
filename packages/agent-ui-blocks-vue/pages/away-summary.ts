import { computed, defineComponent, h, onMounted, onUnmounted, shallowRef } from "vue";
import {
  AwaySummary,
  type AwayItem,
  type AwayKind,
} from "@danzatsu/agent-ui-blocks-vue/away-summary";

const SINCE_AGO = 8_040_000;
const COLLAPSE_AT = 11.5;
const SETTLE_AT = 13.8;
const LOOP_AT = 17;

const BASE: AwayItem[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: Which queue – Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: Send it to Dana or the whole team?",
  },
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit on Stripe after 1,284 invoices",
  },
  {
    id: "auth",
    title: "Auth refactor",
    kind: "done",
    detail: "Opened PR #482 · on staging",
  },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
  { id: "docs", title: "Evalkit docs", kind: "done", detail: "Published 14 pages" },
  { id: "load", title: "Load test", kind: "done", detail: "Passed at 20k events a minute" },
  { id: "flaky", title: "Flaky tests", kind: "done", detail: "Quarantined 3 tests in checkout" },
];

interface Patch {
  kind: AwayKind;
  detail: string;
}

const OUTCOMES: Record<string, Patch> = {
  ingest: { kind: "done", detail: "Answered: Kafka · deploying to staging" },
  weekly: { kind: "done", detail: "Answered: the whole team · sent" },
  billing: { kind: "done", detail: "Retried · synced all 3,900 invoices" },
};

const AT: Record<string, number> = { ingest: 3, billing: 6, weekly: 9 };

const AVATAR = [
  { id: "r0c0", on: 1 },
  { id: "r0c1", on: 0 },
  { id: "r0c2", on: 1 },
  { id: "r1c0", on: 0 },
  { id: "r1c1", on: 1 },
  { id: "r1c2", on: 0 },
  { id: "r2c0", on: 1 },
  { id: "r2c1", on: 0 },
  { id: "r2c2", on: 1 },
];

function resolve(item: AwayItem, elapsed: number, patches: Record<string, Patch>): AwayItem {
  const at = AT[item.id];
  const patch =
    patches[item.id] ??
    (at !== undefined && elapsed >= at && elapsed < SETTLE_AT ? OUTCOMES[item.id] : undefined);
  if (!patch) return item;
  return {
    id: item.id,
    title: item.title,
    kind: patch.kind,
    detail: patch.detail,
    action: item.action,
  };
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const since = Date.now() - SINCE_AGO;
    const elapsed = shallowRef(0);
    const patches = shallowRef<Record<string, Patch>>({});
    const collapse = shallowRef<boolean | null>(null);
    let stopped = false;
    const timers: number[] = [];

    let interval = 0;
    onMounted(() => {
      if (stopped || new URLSearchParams(location.search).get("bare") === "1") return;
      let origin = performance.now();
      interval = window.setInterval(() => {
        if (stopped) return;
        const seconds = (performance.now() - origin) / 1000;
        if (seconds >= LOOP_AT) {
          origin = performance.now();
          elapsed.value = 0;
          return;
        }
        elapsed.value = seconds;
      }, 125);
    });
    onUnmounted(() => {
      window.clearInterval(interval);
      for (const timer of timers) window.clearTimeout(timer);
    });

    const items = computed(() => BASE.map((item) => resolve(item, elapsed.value, patches.value)));

    function stop() {
      if (stopped) return;
      stopped = true;
      const frozen = items.value.filter((item) => OUTCOMES[item.id] && item.kind === "done");
      if (frozen.length === 0) return;
      const next = { ...patches.value };
      for (const item of frozen) next[item.id] = OUTCOMES[item.id]!;
      patches.value = next;
    }

    function act(id: string) {
      stop();
      const item = items.value.find((entry) => entry.id === id);
      const outcome = OUTCOMES[id];
      if (!item || item.kind === "done" || !outcome) return;
      if (item.kind === "failed") {
        const { promise, resolve: settle } = Promise.withResolvers<void>();
        timers.push(
          window.setTimeout(() => {
            patches.value = { ...patches.value, [id]: outcome };
            settle();
          }, 1200),
        );
        return promise;
      }
      patches.value = { ...patches.value, [id]: outcome };
    }

    function stopAutoplay(event: Event) {
      if (!event.isTrusted) return;
      stop();
    }

    return () => {
      const folded = collapse.value ?? (elapsed.value >= COLLAPSE_AT && elapsed.value < SETTLE_AT);
      return h(
        "div",
        { class: "aw-demo", onPointerdownCapture: stopAutoplay, onKeydownCapture: stopAutoplay },
        [
          h("div", { class: "aw-thread" }, [
            h(
              "p",
              { class: "aw-user" },
              "Get ingest onto staging today – ping me if you need anything.",
            ),
            h("div", { class: "aw-agent" }, [
              h(
                "span",
                { class: "aw-avatar", "aria-hidden": "true" },
                AVATAR.map((dot) =>
                  h("i", { key: dot.id, style: dot.on ? undefined : { opacity: 0.25 } }),
                ),
              ),
              h("p", "On it. I’ll split it into tasks and keep going while you’re out."),
            ]),
            h(AwaySummary, {
              since,
              items: items.value,
              collapsed: folded,
              onCollapsedChange: (next: boolean) => {
                stop();
                collapse.value = next;
              },
              onAction: (id: string) => act(id),
            }),
          ]),
          h("div", { class: "aw-composer", "aria-hidden": "true" }, [
            h("span", "Reply to the agent…"),
            h("span", { class: "aw-send" }, [
              h("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none" }, [
                h("path", {
                  d: "M12 19V5M12 5L6 11M12 5L18 11",
                  stroke: "currentColor",
                  "stroke-width": "2",
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                }),
              ]),
            ]),
          ]),
        ],
      );
    };
  },
});
