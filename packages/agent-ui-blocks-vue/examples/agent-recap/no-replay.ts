import { defineComponent, h } from "vue";
import { AgentRecap, type RecapEvent } from "@danzatsu/agent-ui-blocks-vue/agent-recap";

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
  {
    id: "stale",
    kind: "done",
    at: "2026-11-24T20:10",
    title: "Closed stale pull requests",
    count: 6,
    logo: Mark({ letter: "G" }),
  },
  {
    id: "triage",
    kind: "done",
    at: "2026-11-24T22:30",
    title: "Triaged new issues",
    detail: "4 marked urgent",
    count: 17,
    logo: Mark({ letter: "L" }),
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(AgentRecap, {
        events: EVENTS,
        since: "2026-11-24T18:40",
        until: "2026-11-25T08:10",
        locale: "en-US",
        replay: 0,
      });
  },
});
