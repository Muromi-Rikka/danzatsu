import { ChangeDetectionStrategy, Component, computed, viewChild } from "@angular/core";
import type { TemplateRef } from "@angular/core";
import { JudgeBracket } from "@danzatsu/agent-ui-blocks-angular/judge-bracket";
import type { Candidate, JudgeResult } from "@danzatsu/agent-ui-blocks-angular/judge-bracket";

const RESULTS: Record<string, JudgeResult> = {
  "0:0": { winner: "c1", scores: [9.1, 6.2], reason: "The key fixes the cause at the source." },
  "0:1": { winner: "g1", scores: [8.3, 4.1], reason: "The lock keeps retries working." },
  "0:2": { winner: "c2", scores: [8.7, 7.2], reason: "Same safety in fewer files." },
  "0:3": { winner: "x2", scores: [3.8, 5.1], reason: "Refunding at least gets the money back." },
  "1:0": { winner: "c1", scores: [9.2, 8], reason: "The key needs no lock." },
  "1:1": { winner: "c2", scores: [8.8, 4.6], reason: "Deduping stops the second fulfilment." },
  "2:0": {
    winner: "c1",
    scores: [9.4, 8.6],
    reason: "Ship the key; keep the dedupe as a follow-up.",
  },
};

@Component({
  selector: "dz-example",
  imports: [JudgeBracket],
  template: `
    <dz-judge-bracket
      [candidates]="candidates()"
      [results]="results"
      judge="Claude Opus"
      task="Fix: customers charged twice when a payment is retried"
    />
    <ng-template #markA>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.4" text-anchor="middle" font-size="8" fill="currentColor">A</text>
      </svg>
    </ng-template>
    <ng-template #markO>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.4" text-anchor="middle" font-size="8" fill="currentColor">O</text>
      </svg>
    </ng-template>
    <ng-template #markG>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.4" text-anchor="middle" font-size="8" fill="currentColor">G</text>
      </svg>
    </ng-template>
    <ng-template #markX>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.4" text-anchor="middle" font-size="8" fill="currentColor">X</text>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly results = RESULTS;

  private readonly markA = viewChild<TemplateRef<unknown>>("markA");
  private readonly markO = viewChild<TemplateRef<unknown>>("markO");
  private readonly markG = viewChild<TemplateRef<unknown>>("markG");
  private readonly markX = viewChild<TemplateRef<unknown>>("markX");

  protected readonly candidates = computed<Candidate[]>(() => {
    const a = this.markA();
    const o = this.markO();
    const g = this.markG();
    const x = this.markX();
    if (!a || !o || !g || !x) return [];
    return [
      { id: "c1", name: "Idempotency key", icon: a, meta: "Sonnet · 42/42 tests" },
      { id: "o1", name: "Retry guard", icon: o, meta: "GPT-5 · 41/42 tests" },
      { id: "g1", name: "Row lock", icon: g, meta: "Gemini · 42/42 tests" },
      { id: "x1", name: "No retries", icon: x, meta: "Grok · 39/42 tests" },
      { id: "c2", name: "Webhook dedupe", icon: a, meta: "Sonnet · 42/42 tests" },
      { id: "o2", name: "State machine", icon: o, meta: "GPT-5 · 42/42 tests" },
      { id: "g2", name: "Button debounce", icon: g, meta: "Gemini · 40/42 tests" },
      { id: "x2", name: "Refund later", icon: x, meta: "Grok · 42/42 tests" },
    ];
  });
}
