import { defineComponent, h, shallowRef } from "vue";
import {
  AgentOverlapMap,
  type OverlapConflict,
  type OverlapPerson,
} from "@danzatsu/agent-ui-blocks-vue/agent-overlap-map";

const PEOPLE: OverlapPerson[] = [
  { id: "sam", name: "Sam Ortiz", note: "Moving checkout to the new API" },
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
];

const CONFLICTS: OverlapConflict[] = [
  {
    id: "c1",
    label: "Contradicts",
    title: "Priya’s agent raises the Pro limit to 50 seats while Lena’s keeps 25 in the emails",
    severity: "high",
    sides: [
      { personId: "priya", agentName: "Claude Code" },
      { personId: "lena", agentName: "Codex" },
    ],
  },
  {
    id: "c2",
    label: "Same files",
    title: "Three agents are editing billing/invoice.ts at the same time",
    severity: "high",
    sides: [
      { personId: "sam", agentName: "Codex" },
      { personId: "lena", agentName: "Codex" },
      { personId: "marco", agentName: "Gemini CLI" },
    ],
  },
  {
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const lit = shallowRef<string | null>(null);

    return () => {
      const litConflict = CONFLICTS.find((conflict) => conflict.id === lit.value);

      return h("div", { style: { display: "grid", gap: "14px" } }, [
        h(AgentOverlapMap, {
          people: PEOPLE,
          conflicts: CONFLICTS,
          highlightedConflictId: lit.value,
          onHighlightConflict: (id: string | null) => {
            lit.value = id;
          },
        }),
        h(
          "div",
          { style: { display: "grid", gap: "6px" } },
          CONFLICTS.map((conflict) =>
            h(
              "button",
              {
                key: conflict.id,
                type: "button",
                onPointerenter: () => {
                  lit.value = conflict.id;
                },
                onPointerleave: () => {
                  lit.value = null;
                },
                onFocus: () => {
                  lit.value = conflict.id;
                },
                onBlur: () => {
                  lit.value = null;
                },
              },
              `${conflict.severity} · ${conflict.title}`,
            ),
          ),
        ),
        h("p", { style: { margin: "0" } }, [
          litConflict
            ? `Lit on the map: ${litConflict.label}`
            : "Point at a row to light its conflict on the map.",
        ]),
      ]);
    };
  },
});
