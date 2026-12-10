import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { DiffTimeline } from "@danzatsu/agent-ui-blocks-angular/diff-timeline";
import type { DiffEdit } from "@danzatsu/agent-ui-blocks-angular/diff-timeline";

const EDITS: DiffEdit[] = [
  {
    at: 6,
    file: "app/page.tsx",
    added: 22,
    removed: 0,
    diff: [
      { kind: "add", text: 'import { LandingPage } from "@/components/landing-page";' },
      { kind: "add", text: "export default function Page() {" },
    ],
  },
  {
    at: 14,
    file: "components/landing-page.tsx",
    added: 38,
    removed: 0,
    diff: [
      { kind: "add", text: "export function LandingPage() {" },
      { kind: "add", text: '  return <main className="landing">' },
    ],
  },
  {
    at: 30,
    file: "components/hero.tsx",
    added: 44,
    removed: 0,
    diff: [
      { kind: "add", text: "export function Hero({ title }: HeroProps) {" },
      { kind: "add", text: '  return <section className="hero">' },
    ],
  },
  {
    at: 46,
    file: "components/pricing.tsx",
    added: 6,
    removed: 28,
    diff: [
      { kind: "del", text: 'const PLANS = [{ name: "Starter", price: 9 },' },
      { kind: "del", text: '  { name: "Team", price: 29 }];' },
      { kind: "add", text: 'import { PLANS } from "@/lib/plans";' },
    ],
  },
  {
    at: 58,
    file: "lib/brand.ts",
    added: 16,
    removed: 4,
    diff: [
      { kind: "del", text: 'export const accent = "#3b82f6";' },
      { kind: "add", text: 'export const accent = "var(--brand-accent)";' },
    ],
  },
  {
    at: 70,
    file: "components/landing-page.tsx",
    added: 12,
    removed: 8,
    diff: [
      { kind: "del", text: "  <Hero />" },
      { kind: "add", text: '  <Hero title="Ship faster" />' },
      { kind: "add", text: "  <Pricing />" },
    ],
  },
  { at: 84, file: "public/hero.png", added: 0, removed: 0 },
  {
    at: 118,
    file: "components/hero.tsx",
    added: 26,
    removed: 6,
    diff: [
      { kind: "ctx", text: '  <section className="hero">' },
      { kind: "add", text: "    <h1>{title}</h1>" },
      { kind: "add", text: '    <p className="hero__lead">{lead}</p>' },
    ],
  },
  {
    at: 152,
    file: "components/landing-page.tsx",
    added: 24,
    removed: 6,
    diff: [
      { kind: "add", text: "  <Testimonials />" },
      { kind: "add", text: "  <Faq items={faq} />" },
    ],
  },
  {
    at: 212,
    file: "components/hero.test.tsx",
    added: 28,
    removed: 0,
    diff: [
      { kind: "add", text: 'it("loads the hero image eagerly", () => {' },
      { kind: "add", text: '  expect(img).toHaveAttribute("fetchpriority", "high");' },
    ],
  },
];

/** Scrub the run: edits after the chosen moment stay hidden and the head reads as live. */

@Component({
  selector: "dz-example",
  imports: [DiffTimeline],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 720px">
      <dz-diff-timeline
        [agent]="agent"
        [edits]="edits"
        [elapsed]="elapsed()"
        [live]="elapsed() < 226"
        [duration]="240"
      />
      <label style="display: grid; gap: 4px; padding: 0 4px">
        <span>Replay · {{ elapsed() }}s of 240s</span>
        <input
          type="range"
          min="0"
          max="240"
          step="1"
          [value]="elapsed()"
          (input)="onInput($event)"
        />
      </label>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agent = { id: "frontend", name: "Frontend agent" };
  protected readonly edits = EDITS;
  protected readonly elapsed = signal(120);

  protected onInput(event: Event): void {
    this.elapsed.set(Number((event.target as HTMLInputElement).value));
  }
}
