import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentOverlapMap } from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";
import type {
  OverlapConflict,
  OverlapPerson,
} from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";

const PEOPLE: OverlapPerson[] = [
  { id: "sam", name: "Sam Ortiz", note: "Moving checkout to the new API" },
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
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
    id: "c2",
    label: "Same files",
    title: "Three agents are editing billing/invoice.ts at the same time",
    severity: "high",
    sides: [
      { personId: "sam", agentName: "Codex" },
      { personId: "lena", agentName: "Codex" },
      { personId: "marco", agentName: "Gemini CLI" },
    ],
  },
  {
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code" },
      { personId: "priya", agentName: "Claude Code" },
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
        [highlightedConflictId]="lit()"
        (onHighlightConflict)="lit.set($event)"
      />
      <div style="display: grid; gap: 6px">
        @for (conflict of conflicts; track conflict.id) {
          <button
            type="button"
            (pointerenter)="lit.set(conflict.id)"
            (pointerleave)="lit.set(null)"
            (focus)="lit.set(conflict.id)"
            (blur)="lit.set(null)"
          >
            {{ conflict.severity }} · {{ conflict.title }}
          </button>
        }
      </div>
      <p style="margin: 0">{{ litText() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly people = PEOPLE;
  protected readonly conflicts = CONFLICTS;
  protected readonly lit = signal<string | null>(null);
  protected readonly litText = computed(() => {
    const conflict = CONFLICTS.find((entry) => entry.id === this.lit());
    return conflict
      ? `Lit on the map: ${conflict.label}`
      : "Point at a row to light its conflict on the map.";
  });
}
