import { defineComponent, h, shallowRef } from "vue";
import {
  ApprovalGates,
  type ApprovalDecisionKind,
  type ApprovalGate,
} from "@danzatsu/agent-ui-blocks-vue/approval-gates";

const INITIAL: ApprovalGate[] = [
  {
    id: "email",
    agent: "Growth agent",
    kind: "message",
    action: "Email 1,284 trial users",
    reason: "Sends to customers outside the team",
    status: "open",
    at: "just now",
    input:
      "Subject: New plans, same price for you\n\nHi {first_name}, we're changing our plans on Monday. As a trial user you keep today's price for a year.",
    context: ["Exported 1,284 trial users from HubSpot", "Drafted the announcement"],
    holds: ["Schedule the send"],
    note: "The draft is ready for your read.",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const gates = shallowRef<ApprovalGate[]>(INITIAL);

    const decide = (id: string, decision: ApprovalDecisionKind, value?: string) => {
      gates.value = gates.value.map((gate) =>
        gate.id === id
          ? {
              ...gate,
              status: decision,
              at: "just now",
              note:
                decision === "edited" && value
                  ? `Changed to: ${value.split("\n")[0] ?? value}`
                  : gate.note,
            }
          : gate,
      );
    };

    return () =>
      h(ApprovalGates, {
        gates: gates.value,
        task: "Launch the new pricing page",
        onDecide: decide,
      });
  },
});
