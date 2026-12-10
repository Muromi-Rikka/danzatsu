import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ApprovalGates } from "@danzatsu/agent-ui-blocks-angular/approval-gates";
import type {
  ApprovalDecisionKind,
  ApprovalGate,
} from "@danzatsu/agent-ui-blocks-angular/approval-gates";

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

@Component({
  selector: "dz-example",
  imports: [ApprovalGates],
  template: `
    <dz-approval-gates
      [gates]="gates()"
      task="Launch the new pricing page"
      (onDecide)="decide($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly gates = signal<ApprovalGate[]>(INITIAL);

  protected decide(event: { id: string; decision: ApprovalDecisionKind; value?: string }): void {
    this.gates.update((current) =>
      current.map((gate) =>
        gate.id === event.id
          ? {
              ...gate,
              status: event.decision,
              at: "just now",
              note:
                event.decision === "edited" && event.value
                  ? `Changed to: ${event.value.split("\n")[0] ?? event.value}`
                  : gate.note,
            }
          : gate,
      ),
    );
  }
}
