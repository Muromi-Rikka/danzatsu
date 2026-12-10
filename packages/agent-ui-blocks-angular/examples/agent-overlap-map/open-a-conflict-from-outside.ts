import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentOverlapMap } from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";
import type {
  OverlapConflict,
  OverlapPerson,
} from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";

const PEOPLE: OverlapPerson[] = [
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
  { id: "elif", name: "Elif Demir", note: "Billing docs" },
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
    id: "c7",
    label: "Contradicts",
    title: "Elif’s agent rounds invoice totals per line while Marco’s rounds once per invoice",
    severity: "high",
    sides: [
      { personId: "elif", agentName: "Gemini CLI" },
      { personId: "marco", agentName: "Gemini CLI" },
    ],
  },
  {
    id: "c5",
    label: "Same files",
    title: "Priya’s and Marco’s agents both touched tokens/colors.css",
    severity: "low",
    sides: [
      { personId: "priya", agentName: "Codex" },
      { personId: "marco", agentName: "Claude Code" },
    ],
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentOverlapMap],
  template: `
    <div style="display: grid; gap: 14px">
      <dz-agent-overlap-map
        [people]="people"
        [conflicts]="conflicts"
        [selectedConflictId]="picked()"
        (onSelectConflict)="picked.set($event)"
      />
      <div style="display: grid; gap: 8px">
        @for (conflict of conflicts; track conflict.id) {
          <button type="button" (click)="picked.set(conflict.id)">Open {{ conflict.id }}</button>
        }
        <button type="button" (click)="picked.set(null)">Close its card</button>
      </div>
      <p style="margin: 0">{{ pickedText() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly people = PEOPLE;
  protected readonly conflicts = CONFLICTS;
  protected readonly picked = signal<string | null>(null);
  protected readonly pickedText = computed(
    () =>
      CONFLICTS.find((conflict) => conflict.id === this.picked())?.title ??
      "No conflict card is open.",
  );
}
