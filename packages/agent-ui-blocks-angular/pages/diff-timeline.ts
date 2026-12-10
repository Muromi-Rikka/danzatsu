import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { DiffTimeline } from "@danzatsu/agent-ui-blocks-angular/diff-timeline";
import type { DiffEdit } from "@danzatsu/agent-ui-blocks-angular/diff-timeline";

const RUN = 226;
const SPEED = 18;
const RESET = 307;
const START_DELAY = 600;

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
    at: 98,
    file: "app/page.tsx",
    added: 14,
    removed: 10,
    diff: [
      { kind: "del", text: "export const revalidate = 0;" },
      { kind: "add", text: "export const revalidate = 3600;" },
    ],
  },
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
    at: 132,
    file: "components/pricing.tsx",
    added: 20,
    removed: 12,
    diff: [
      { kind: "del", text: "{PLANS.map((p) => <li>{p.name}</li>)}" },
      { kind: "add", text: "{PLANS.map((p) => <PlanCard key={p.id} plan={p} />)}" },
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
    at: 162,
    file: "components/hero.test.tsx",
    added: 58,
    removed: 0,
    diff: [
      { kind: "add", text: 'it("renders the title", () => {' },
      { kind: "add", text: '  render(<Hero title="Ship faster" />);' },
    ],
  },
  {
    at: 188,
    file: "components/hero.tsx",
    added: 6,
    removed: 9,
    diff: [
      { kind: "del", text: '<Image src="/hero.png" priority alt="" />' },
      { kind: "add", text: "<Image" },
      { kind: "add", text: '  src="/hero.png" priority alt="Product preview"' },
    ],
  },
  {
    at: 200,
    file: "lib/brand.ts",
    added: 4,
    removed: 11,
    diff: [
      { kind: "del", text: "export const legacyColors = {" },
      { kind: "add", text: "export const colors = tokens.color;" },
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

@Component({
  selector: "dz-page",
  imports: [DiffTimeline],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-diff-timeline
        [agent]="agent"
        context="PR #214"
        [edits]="edits"
        [elapsed]="elapsed()"
        [live]="elapsed() < 226"
        [duration]="240"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly agent = { id: "frontend", name: "Frontend agent" };
  protected readonly edits = EDITS;
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly elapsed = signal(this.bare ? 0 : RUN);

  private playing = true;
  private frame = 0;

  constructor() {
    effect((onCleanup) => {
      if (this.bare || globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      this.playing = true;
      let start = performance.now() + START_DELAY;
      this.elapsed.set(0);
      const tick = (now: number) => {
        if (!this.playing) return;
        const clock = Math.max(0, ((now - start) / 1000) * SPEED);
        if (clock >= RESET) start = now + START_DELAY;
        this.elapsed.set(Math.min(RUN, clock));
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(this.frame));
    });
  }

  protected stop(event: Event): void {
    if (!this.playing || !event.isTrusted) return;
    this.playing = false;
    this.elapsed.set(RUN);
  }
}
