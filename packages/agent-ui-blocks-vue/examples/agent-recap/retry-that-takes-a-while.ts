import { defineComponent, h, shallowRef } from "vue";
import {
  AgentRecap,
  type RecapAction,
  type RecapEvent,
} from "@danzatsu/agent-ui-blocks-vue/agent-recap";

function Mark({ letter }: { letter: string }) {
  return h("svg", { width: "18", height: "18", viewBox: "0 0 18 18", "aria-hidden": "true" }, [
    h("circle", {
      cx: "9",
      cy: "9",
      r: "7",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
    h(
      "text",
      {
        x: "9",
        y: "12.2",
        "text-anchor": "middle",
        "font-size": "8",
        fill: "currentColor",
      },
      letter,
    ),
  ]);
}

const EVENTS: RecapEvent[] = [
  {
    id: "refund",
    kind: "needs",
    at: "2026-11-25T02:14",
    title: "Refund $240 to Acme Corp",
    detail: "Support agent · over the $200 auto-approve limit",
    logo: Mark({ letter: "S" }),
    action: "Approve",
    doneLabel: "Approved",
  },
  {
    id: "merge",
    kind: "needs",
    at: "2026-11-25T04:37",
    title: "Merge the checkout fix",
    detail: "All 212 tests green · needs a code owner",
    logo: Mark({ letter: "G" }),
    action: "Merge",
    doneLabel: "Merged",
  },
  {
    id: "sync",
    kind: "failed",
    at: "2026-11-25T03:02",
    title: "Contact sync to the CRM",
    detail: "Token expired after 1,284 of 3,900 contacts",
    logo: Mark({ letter: "C" }),
  },
  {
    id: "tickets",
    kind: "done",
    at: "2026-11-24T19:05",
    title: "Answered support tickets",
    detail: "first reply in 2 min",
    count: 38,
    logo: Mark({ letter: "S" }),
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const line = shallowRef("Overnight: two approvals, one retry, 38 tickets.");

    const handle = async (event: RecapEvent, action: RecapAction) => {
      if (action === "primary" && event.kind === "failed") {
        line.value = `Retrying ${event.title}…`;
        const { promise, resolve } = Promise.withResolvers<void>();
        window.setTimeout(resolve, 1500);
        await promise;
        line.value = `${event.title} retried from the start.`;
        return;
      }
      line.value = action === "review" ? `Reviewing ${event.title}.` : `${event.title} handled.`;
    };

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("span", null, line.value),
        h(AgentRecap, {
          events: EVENTS,
          since: "2026-11-24T18:40",
          until: "2026-11-25T08:10",
          locale: "en-US",
          onAction: handle,
          onUndo: (event: RecapEvent) => {
            line.value = `Undid ${event.title}.`;
          },
          onRedo: (event: RecapEvent) => {
            line.value = `Redid ${event.title}.`;
          },
        }),
      ]);
  },
});
