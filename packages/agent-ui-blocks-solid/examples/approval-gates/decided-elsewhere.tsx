import { createSignal } from "solid-js";
import { ApprovalGates, type ApprovalGate } from "@danzatsu/agent-ui-blocks-solid/approval-gates";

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

export default function Example() {
  const [gates, setGates] = createSignal<ApprovalGate[]>(INITIAL);
  const approvedElsewhere = () => gates().every((gate) => gate.status !== "open");

  const approveElsewhere = () => {
    setGates((current) =>
      current.map((gate) =>
        gate.id === "prices" && gate.status === "open"
          ? { ...gate, status: "approved", at: "just now" }
          : gate,
      ),
    );
  };

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <ApprovalGates gates={gates()} task="Launch the new pricing page" />
      <button type="button" onClick={approveElsewhere} disabled={approvedElsewhere()}>
        {approvedElsewhere() ? "Approved from elsewhere" : "Approve this one from elsewhere"}
      </button>
    </div>
  );
}
