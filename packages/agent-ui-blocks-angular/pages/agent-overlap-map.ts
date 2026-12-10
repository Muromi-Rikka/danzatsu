import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { AgentOverlapMap } from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";
import type {
  OverlapConflict,
  OverlapHarness,
  OverlapPerson,
} from "@danzatsu/agent-ui-blocks-angular/agent-overlap-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const PEOPLE: OverlapPerson[] = [
  { id: "sam", name: "Sam Ortiz", note: "Moving checkout to the new API" },
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
  { id: "ava", name: "Ava Chen", note: "Design tokens" },
  { id: "jonas", name: "Jonas Weber", note: "Onboarding flow" },
  { id: "noah", name: "Noah Kim", note: "Usage-based billing" },
  { id: "elif", name: "Elif Demir", note: "Billing docs" },
  { id: "tom", name: "Tom Becker", note: "Dashboard theming" },
];

const CONFLICTS: OverlapConflict[] = [
  {
    id: "c1",
    label: "Contradicts",
    title: "Priya’s agent raises the Pro limit to 50 seats while Lena’s keeps 25 in the emails",
    severity: "high",
    sides: [
      { personId: "priya", agentName: "Claude Code", harness: "claude-code" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
    ],
  },
  {
    id: "c2",
    label: "Same files",
    title: "Three agents are editing billing/invoice.ts at the same time",
    severity: "high",
    sides: [
      { personId: "sam", agentName: "Codex", harness: "codex" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
      { personId: "marco", agentName: "Gemini CLI", harness: "gemini-cli" },
    ],
  },
  {
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code", harness: "claude-code" },
      { personId: "priya", agentName: "Claude Code", harness: "claude-code" },
    ],
  },
  {
    id: "c4",
    label: "Out of sync",
    title: "Marco’s agent still uses the old price IDs Priya’s agent replaced this morning",
    severity: "medium",
    sides: [
      { personId: "marco", agentName: "Gemini CLI", harness: "gemini-cli" },
      { personId: "priya", agentName: "Claude Code", harness: "claude-code" },
    ],
  },
  {
    id: "c5",
    label: "Same files",
    title: "Sam’s and Ava’s agents both touched tokens/colors.css",
    severity: "low",
    sides: [
      { personId: "sam", agentName: "Codex", harness: "codex" },
      { personId: "ava", agentName: "Claude Code", harness: "claude-code" },
    ],
  },
  {
    id: "c6",
    label: "Same work",
    title: "Noah’s and Elif’s agents are both writing the usage-based billing guide",
    severity: "medium",
    sides: [
      { personId: "noah", agentName: "Codex", harness: "codex" },
      { personId: "elif", agentName: "Gemini CLI", harness: "gemini-cli" },
    ],
  },
  {
    id: "c7",
    label: "Contradicts",
    title: "Elif’s agent rounds invoice totals per line while Marco’s rounds once per invoice",
    severity: "high",
    sides: [
      { personId: "elif", agentName: "Gemini CLI", harness: "gemini-cli" },
      { personId: "marco", agentName: "Gemini CLI", harness: "gemini-cli" },
    ],
  },
  {
    id: "c8",
    label: "Same files",
    title: "Tom’s and Ava’s agents both changed tailwind.config.ts",
    severity: "low",
    sides: [
      { personId: "tom", agentName: "Claude Code", harness: "claude-code" },
      { personId: "ava", agentName: "Claude Code", harness: "claude-code" },
    ],
  },
];

@Component({
  selector: "dz-page",
  imports: [AgentOverlapMap, ModelMark],
  template: `
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    <dz-agent-overlap-map [people]="people" [conflicts]="conflicts" [harnesses]="harnesses()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");

  protected readonly people = PEOPLE;
  protected readonly conflicts = CONFLICTS;
  protected readonly harnesses = computed<Record<string, OverlapHarness>>(() => ({
    codex: { name: "Codex", logo: this.openai() },
    "claude-code": { name: "Claude Code", logo: this.claude() },
    "gemini-cli": { name: "Gemini CLI", logo: this.gemini() },
  }));
}
