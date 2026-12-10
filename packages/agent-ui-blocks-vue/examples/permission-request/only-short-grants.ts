import { defineComponent, h, shallowRef } from "vue";
import {
  PermissionRequest,
  type PermissionDecision,
  type PermissionPreview,
} from "@danzatsu/agent-ui-blocks-vue/permission-request";

const TABLES: PermissionPreview[] = [
  { id: "invoices", label: "invoices", meta: "4,120 rows" },
  { id: "charges", label: "charges", meta: "18,904 rows" },
  { id: "refunds", label: "refunds", meta: "312 rows" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const grant = shallowRef<PermissionDecision | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(PermissionRequest, {
          agent: { name: "Ops agent", model: "Gemini 3.8 Flash" },
          action: "read the billing table",
          target: "warehouse · read-only",
          risk: "safe",
          reason: "Reconciling last month's refunds against the invoices table.",
          previewTitle: "Tables in scope",
          preview: TABLES,
          scopes: ["once", "timed"],
          duration: 15,
          decision: grant.value,
          onDecisionChange: (next: PermissionDecision | null) => {
            grant.value = next;
          },
        }),
        h(
          "span",
          grant.value === null
            ? "Waiting for you – no grant yet."
            : grant.value.allow
              ? grant.value.scope === "timed"
                ? "Granted until the 15-minute window runs out."
                : "Granted once – the next read asks again."
              : "Declined – the agent has to ask again.",
        ),
      ]);
  },
});
