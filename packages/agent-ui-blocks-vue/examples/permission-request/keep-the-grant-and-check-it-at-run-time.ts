import { defineComponent, h, shallowRef } from "vue";
import {
  PermissionRequest,
  type PermissionDecision,
  type PermissionPreview,
} from "@danzatsu/agent-ui-blocks-vue/permission-request";

const MailGlyph = () =>
  h(
    "svg",
    {
      width: "14",
      height: "14",
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.3",
      "aria-hidden": "true",
    },
    [
      h("rect", { x: "1.8", y: "3.2", width: "12.4", height: "9.6", rx: "1.4" }),
      h("path", { d: "m2.4 4 5.6 4.6L13.6 4" }),
    ],
  );

const NOW = Date.now();

const RECIPIENTS: PermissionPreview[] = [
  { id: "a", label: "anna.berg@northwind.com", meta: "Trial ends Fri", icon: h(MailGlyph) },
  { id: "b", label: "j.chen@lumen.io", meta: "Trial ends Sat", icon: h(MailGlyph) },
  { id: "c", label: "maria@acme-retail.co", meta: "Trial ends Sat", icon: h(MailGlyph) },
];

export default defineComponent({
  name: "Example",
  setup() {
    const grant = shallowRef<PermissionDecision | null>(null);
    const run = shallowRef<string | null>(null);
    const allowed = () =>
      grant.value?.allow === true &&
      (grant.value.scope !== "timed" || (grant.value.until ?? 0) > NOW);

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(PermissionRequest, {
          agent: { name: "Sales agent", model: "DeepSeek V4" },
          action: "send 40 emails",
          target: "Gmail · to customers",
          risk: "risky",
          reason:
            "Follow-ups for everyone who started a trial last week and hasn't logged in since.",
          previewTitle: "Recipients",
          preview: RECIPIENTS,
          decision: grant.value,
          onDecisionChange: (next: PermissionDecision | null) => {
            run.value = null;
            grant.value = next;
          },
        }),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            `Run-time check: ${
              allowed() ? "allowed to send" : "no live grant – the agent must ask again"
            }`,
          ),
          h(
            "button",
            {
              type: "button",
              onClick: () => {
                run.value = allowed() ? "Ran – sent 40 emails." : "Stopped – asked you first.";
              },
            },
            "Run “send 40 emails”",
          ),
          run.value ? h("span", run.value) : null,
        ]),
      ]);
  },
});
