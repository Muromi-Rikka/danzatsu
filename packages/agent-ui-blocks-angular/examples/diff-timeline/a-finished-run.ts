import { ChangeDetectionStrategy, Component } from "@angular/core";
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

/** The run is over: every edit is on the timeline and the header reads as finished. */

@Component({
  selector: "dz-example",
  imports: [DiffTimeline],
  template: `
    <dz-diff-timeline
      [agent]="agent"
      context="PR #214"
      [edits]="edits"
      [elapsed]="226"
      [duration]="240"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agent = { id: "frontend", name: "Frontend agent" };
  protected readonly edits = EDITS;
}
