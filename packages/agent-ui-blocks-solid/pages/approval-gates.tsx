import { createEffect, createMemo, createSignal, Show } from "solid-js";
import {
  ApprovalGates,
  type ApprovalGate,
  type ApprovalGateStatus,
} from "@danzatsu/agent-ui-blocks-solid/approval-gates";

// The demo chunk's script: each gate enters at `from`, each decision lands at `decide.at`.
type Decide = { at: number; status: ApprovalGateStatus; note?: string };

type ScriptEntry = {
  from?: number;
  gate: ApprovalGate;
  decide?: Decide;
};

const SCRIPT: ScriptEntry[] = [
  {
    gate: {
      id: "migrate",
      agent: "Coder",
      logo: "claude",
      kind: "tool",
      action: "Run the database migration",
      reason: "Writes to the production database",
      status: "approved",
      at: "6m ago",
      input: `{\n  "migration": "2026_11_05_add_seat_prices",\n  "database": "prod-eu-1",\n  "dry_run": false\n}`,
      files: ["prices", "plans", "subscriptions"],
      context: ["Wrote 2026_11_05_add_seat_prices.sql", "Dry run passed on staging"],
    },
  },
  {
    gate: {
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
            { type: "del", text: '  team: { seat: 12, currency: "usd" },' },
            { type: "add", text: '  team: { seat: 15, currency: "usd", minSeats: 3 },' },
            { type: "same", text: "};" },
          ],
        },
      ],
      files: ["src/billing/pricing.ts"],
      context: [
        "Migration approved",
        "Created the Stripe prices in test mode",
        "Checkout tests passed",
      ],
      holds: ["Deploy to production", "Post to #launch"],
    },
    decide: { at: 3.6, status: "approved" },
  },
  {
    gate: {
      id: "email",
      agent: "Growth agent",
      kind: "message",
      action: "Email 1,284 trial users",
      reason: "Sends to customers outside the team",
      status: "open",
      at: "just now",
      input: `Subject: New plans, same price for you\n\nHi {first_name}, we're changing our plans on Monday. As a trial user you keep today's price for a year.`,
      context: ["Exported 1,284 trial users from HubSpot", "Drafted the announcement"],
      holds: ["Schedule the send"],
    },
    decide: {
      at: 7.4,
      status: "edited",
      note: "Changed to: Subject: Our new plans – your price stays",
    },
  },
  {
    from: 5.2,
    gate: {
      id: "browser",
      agent: "Researcher",
      kind: "agent",
      action: "Start a browser agent",
      reason: "Signs up for competitor trials on its own",
      status: "open",
      at: "just now",
      input:
        "Sign up for free trials at Linear, Notion and Figma with a fresh email and note what each checkout asks for.",
      context: ["Searched competitor pricing", "Read 3 pricing pages"],
      holds: ["Compare checkout flows"],
    },
    decide: {
      at: 10.6,
      status: "rejected",
      note: "Rejected – read public pages only, no sign-ups",
    },
  },
];

const LOOP_AT = 14;
const LIVE_BEFORE = 10.6;

const withDecision = (gate: ApprovalGate, decide: Decide): ApprovalGate => ({
  ...gate,
  status: decide.status,
  note: decide.note,
  at: "just now",
});

function gatesAt(t: number): ApprovalGate[] {
  return SCRIPT.filter((entry) => t >= (entry.from ?? 0)).map((entry) =>
    entry.decide && t >= entry.decide.at ? withDecision(entry.gate, entry.decide) : entry.gate,
  );
}

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [t, setT] = createSignal(0);
  const [round, setRound] = createSignal(0);
  const [stopped, setStopped] = createSignal(bare);
  const gates = createMemo(() => gatesAt(t()));

  createEffect(
    () => stopped(),
    (halted) => {
      if (bare || halted) return undefined;
      let start = performance.now();
      const tick = window.setInterval(() => {
        let next = (performance.now() - start) / 1000;
        if (next >= LOOP_AT) {
          start = performance.now();
          next = 0;
          setT(next);
          setRound((value) => value + 1);
          return;
        }
        setT(next);
      }, 100);
      return () => window.clearInterval(tick);
    },
  );

  const stop = (event: Event) => {
    if (!event.isTrusted) return;
    setStopped(true);
  };

  return (
    <div class="ag-demo" onPointerDown={stop} onKeyDown={stop}>
      <Show keyed when={String(round())}>
        <ApprovalGates
          gates={gates()}
          task="Launch the new pricing page"
          live={t() < LIVE_BEFORE}
          onDecide={() => setStopped(true)}
        />
      </Show>
    </div>
  );
}
