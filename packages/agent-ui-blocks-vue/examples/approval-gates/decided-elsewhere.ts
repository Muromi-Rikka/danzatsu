import { computed, defineComponent, h, shallowRef } from "vue";
import { ApprovalGates, type ApprovalGate } from "@danzatsu/agent-ui-blocks-vue/approval-gates";

const INITIAL: ApprovalGate[] = [
  {
    id: "migrate",
    agent: "Coder",
    logo: "claude",
    kind: "tool",
    action: "Run the database migration",
    reason: "Writes to the production database",
    status: "approved",
    at: "6m ago",
    input:
      '{\n  "migration": "add_seat_prices",\n  "database": "prod-eu-1",\n  "dry_run": false\n}',
    context: ["Wrote the SQL migration", "Dry run passed on staging"],
  },
  {
    id: "prices",
    agent: "Coder",
    logo: "claude",
    kind: "file",
    action: "Change prices in pricing.ts",
    reason: "Changes what customers pay from Monday",
    status: "open",
    at: "1m ago",
    diff: [
      {
        file: "src/billing/pricing.ts",
        lines: [
          { type: "same", text: "export const plans = {" },
          { type: "del", text: '  pro: { seat: 8, currency: "usd" },' },
          { type: "add", text: '  pro: { seat: 10, currency: "usd" },' },
          { type: "same", text: "};" },
        ],
      },
    ],
    files: ["src/billing/pricing.ts"],
    context: ["Migration approved", "Checkout tests passed"],
    holds: ["Deploy to production"],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const gates = shallowRef<ApprovalGate[]>(INITIAL);
    const approvedElsewhere = computed(() => gates.value.every((gate) => gate.status !== "open"));

    const approveElsewhere = () => {
      gates.value = gates.value.map((gate) =>
        gate.id === "prices" && gate.status === "open"
          ? { ...gate, status: "approved", at: "just now" }
          : gate,
      );
    };

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(ApprovalGates, { gates: gates.value, task: "Launch the new pricing page" }),
        h(
          "button",
          { type: "button", onClick: approveElsewhere, disabled: approvedElsewhere.value },
          approvedElsewhere.value ? "Approved from elsewhere" : "Approve this one from elsewhere",
        ),
      ]);
  },
});
