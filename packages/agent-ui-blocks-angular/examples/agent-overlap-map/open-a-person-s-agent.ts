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
  { id: "ava", name: "Ava Chen", note: "Design tokens" },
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
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
  {
    id: "c4",
    label: "Out of sync",
    title: "Marco’s agent still uses the old price IDs Priya’s agent replaced this morning",
    severity: "medium",
    sides: [
      { personId: "marco", agentName: "Gemini CLI" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
  {
    id: "c5",
    label: "Same files",
    title: "Sam’s and Ava’s agents both touched tokens/colors.css",
    severity: "low",
    sides: [
      { personId: "sam", agentName: "Codex" },
      { personId: "ava", agentName: "Claude Code" },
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
        [selectedPersonId]="person()"
        (onSelectPerson)="person.set($event)"
      />
      <div style="display: grid; gap: 8px">
        @for (entry of people.slice(0, 4); track entry.id) {
          <button type="button" (click)="person.set(entry.id)">{{ entry.name }}</button>
        }
      </div>
      <p style="margin: 0">{{ personText() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly people = PEOPLE;
  protected readonly conflicts = CONFLICTS;
  protected readonly person = signal<string | null>("priya");
  protected readonly personText = computed(() => {
    const id = this.person();
    if (!id) return "No agent card is open.";
    const name = PEOPLE.find((entry) => entry.id === id)?.name ?? id;
    return `Open agent card for ${name}.`;
  });
}
