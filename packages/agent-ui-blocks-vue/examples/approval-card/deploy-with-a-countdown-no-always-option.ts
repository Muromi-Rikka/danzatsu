import { defineComponent, h, shallowRef } from "vue";
import { ApprovalCard, type ApprovalStatus } from "@danzatsu/agent-ui-blocks-vue/approval-card";

interface DeployFact {
  label: string;
  value: string;
}

const FACTS: DeployFact[] = [
  { label: "Commit", value: "4f2c1e9 · main" },
  { label: "Migrations", value: "3 pending" },
  { label: "Rollback", value: "Revert the previous image" },
];

const RocketGlyph = () =>
  h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M15 6.5c2-2 4-3.5 6-3.5 0 2-1.5 4-3.5 6-1 1-2.9 3.4-4.5 4l-1.5.5-1-1 .5-1.5c.6-1.6 3-3.5 4-4.5Z",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.5",
    }),
    h("path", {
      d: "m13 15-1 5-2-2-3-2-2-3 2-2",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.5",
    }),
  ]);

export default defineComponent({
  name: "Example",
  setup() {
    const status = shallowRef<ApprovalStatus>("pending");
    const note = shallowRef("The window closes when the countdown ends.");

    return () =>
      h(ApprovalCard, {
        title: "Deploy to production",
        description: "main @ 4f2c1e9 · 3 migrations",
        risk: "high",
        icon: h(RocketGlyph),
        allowAlways: false,
        expiresIn: 90,
        status: status.value,
        actions: "card",
        details: FACTS,
        onApprove: () => {
          note.value = "Approved – deploying the new image.";
          status.value = "approved";
        },
        onDeny: () => {
          note.value = "Declined – the deploy was stopped.";
          status.value = "denied";
        },
        onExpire: () => {
          note.value = "Expired – a new deploy request is needed.";
          status.value = "denied";
        },
        preview: h("span", note.value),
      });
  },
});
