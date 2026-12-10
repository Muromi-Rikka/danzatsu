import { defineComponent, h } from "vue";
import { DecisionTree, type Decision } from "@danzatsu/agent-ui-blocks-vue/decision-tree";

const Spark = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("path", {
    d: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
    fill: "currentColor",
  }),
]);

const Triangle = h("svg", { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" }, [
  h("path", { d: "M12 4l10 16H2z" }),
]);

const Unplug = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("path", {
    d: "M6 6l12 12M9 3v5M15 3v5M5 11h14M8 15h8",
    stroke: "currentColor",
    "stroke-width": "2",
  }),
]);

const CARD = h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
  h("rect", {
    x: "3",
    y: "5",
    width: "18",
    height: "14",
    rx: "2.5",
    stroke: "currentColor",
    "stroke-width": "2",
  }),
  h("path", { d: "M3 10h18M7 15h4", stroke: "currentColor", "stroke-width": "2" }),
]);

const decisions: Decision[] = [
  {
    id: "deploy",
    question: "Checkout errors jumped to 18% after deploy #482 – what should I do?",
    context: "2,140 errors in 12 minutes · about $3.2k in orders an hour at risk.",
    agent: "Incident agent",
    model: "Claude Opus 5.5",
    icon: Spark,
    risk: "high",
    options: [
      {
        label: "Roll back to #481",
        icon: Triangle,
        pick: true,
        next: {
          question: "Tell customers about it?",
          options: [
            {
              label: "Post on the status page",
              pick: true,
              effects: ["Public · updates every 15 min"],
            },
            {
              label: "Only tell the team",
              effects: ["#incidents only · nothing public"],
            },
          ],
        },
      },
      {
        label: "Ship a hotfix",
        next: {
          question: "Wait for the test run?",
          options: [
            {
              label: "Ship right away",
              effects: [
                [
                  {
                    text: "Skips 1,284 tests",
                    note: "The last hotfix that skipped the tests broke refunds for two hours.",
                    source: "GitHub · PR #455",
                  },
                ],
              ],
            },
            {
              label: "After the tests",
              effects: ["14 min · errors keep coming"],
            },
          ],
        },
      },
      {
        label: "Turn the flag off",
        icon: Unplug,
        effects: ["New checkout off for 30%", "The old one takes over"],
      },
    ],
  },
  {
    id: "renewal",
    question: "Acme wants 25% off their $84k renewal or they'll switch – how should I respond?",
    context: "Renewal in 9 days · 212 seats · they asked twice on yesterday's call.",
    agent: "Sales agent",
    model: "GPT-6 Sol",
    icon: Spark,
    risk: "medium",
    options: [
      {
        label: "Offer 15% instead",
        pick: true,
        next: {
          question: "Tie it to a longer contract?",
          options: [
            {
              label: "Only with 2 years",
              pick: true,
              effects: ["$71.4k a year until 2028"],
            },
            {
              label: "For one year",
              effects: ["$71.4k · renews at full price"],
            },
          ],
        },
      },
      {
        label: "Ask the VP",
        next: {
          question: "What should I send along?",
          options: [
            {
              label: "The call notes",
              effects: ["Summary of yesterday's call"],
            },
            {
              label: "Usage and margin",
              effects: [
                [
                  {
                    text: "Margin drops to 41%",
                    note: "Finance set a 45% floor for any discount above 20%.",
                    source: "Finance · discount policy",
                  },
                ],
              ],
            },
          ],
        },
      },
      {
        label: "Accept 25%",
        icon: CARD,
        effects: [
          [
            {
              text: "$63k a year · needs sign-off",
              note: "Anything above 20% off needs the CRO's approval before the quote goes out.",
              source: "Salesforce · approval rules",
            },
          ],
        ],
      },
    ],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(DecisionTree, { decisions, allowOther: false });
  },
});
