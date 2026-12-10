import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { ReasoningSummary } from "@danzatsu/agent-ui-blocks-angular/reasoning-summary";
import type { ReasonSource, ReasonStep } from "@danzatsu/agent-ui-blocks-angular/reasoning-summary";

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", ms: 1800 },
  { id: "s2", kind: "search", label: "Searched GitHub issues for 429 errors", ms: 1500 },
  { id: "s3", kind: "analyze", label: "Compared the limits across three plans", ms: 2200 },
  { id: "s4", kind: "search", label: "Read the Notion API limits page", ms: 900 },
  { id: "s5", kind: "analyze", label: "Cross-checked the Linear tickets", ms: 1700 },
  { id: "s6", kind: "check", label: "Confirmed the banner in the Figma file", ms: 800 },
];

@Component({
  selector: "dz-example",
  imports: [ReasoningSummary],
  styles: [":host { display: contents; }"],
  template: `
    <dz-reasoning-summary [steps]="steps" [sources]="sources()" [sourceCount]="24" />
    <ng-template #gh
      ><svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#24292f" /></svg
    ></ng-template>
    <ng-template #no
      ><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="#111" /></svg
    ></ng-template>
    <ng-template #li
      ><svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#5E6AD2" /></svg
    ></ng-template>
    <ng-template #fi
      ><svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#0ACF83" /></svg
    ></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly gh = viewChild.required<TemplateRef<unknown>>("gh");
  private readonly no = viewChild.required<TemplateRef<unknown>>("no");
  private readonly li = viewChild.required<TemplateRef<unknown>>("li");
  private readonly fi = viewChild.required<TemplateRef<unknown>>("fi");
  protected readonly steps = STEPS;
  protected readonly sources = computed<ReasonSource[]>(() => [
    {
      id: "gh",
      name: "GitHub",
      logo: this.gh(),
      detail: "11 issues · 3 PRs",
      href: "https://github.com/acme/api/issues",
    },
    {
      id: "no",
      name: "Notion",
      logo: this.no(),
      detail: "API limits",
    },
    {
      id: "li",
      name: "Linear",
      logo: this.li(),
      detail: "6 tickets",
    },
    {
      id: "fi",
      name: "Figma",
      logo: this.fi(),
      detail: "Rate limit banner",
    },
  ]);
}
