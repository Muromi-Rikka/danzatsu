import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { AgentTiming } from "@danzatsu/agent-ui-blocks-angular/agent-timing";
import type {
  TimingParticipant,
  TimingRelay,
  TimingSegment,
} from "@danzatsu/agent-ui-blocks-angular/agent-timing";

/** The seeded moment, in seconds into the run. */
const CAPTURED = 0.6333;
/** The run ends at 46s; the demo holds the finished chart until 55.6s, then loops. */
const DURATION = 46;
const HOLD = 55.6;
/** The demo plays the run at 3× real time. */
const SPEED = 3;
/** With reduced motion the demo seeds the run just before its last beats and stays still. */
const STILL = 36;

const participants: TimingParticipant[] = [
  { id: "you", name: "You", kind: "person" },
  { id: "lead", name: "Lead" },
  { id: "coder", name: "Coder" },
  { id: "tester", name: "Tester" },
  { id: "reviewer", name: "Reviewer" },
  { id: "docs", name: "Docs" },
];

const segments: TimingSegment[] = [
  { who: "lead", state: "thinking", start: 0.6, end: 4, label: "Planning the fix" },
  { who: "lead", state: "tool", start: 4, end: 8, label: "search_code" },
  { who: "lead", state: "thinking", start: 9, end: 10.5, label: "Splitting the work" },
  { who: "coder", state: "thinking", start: 9, end: 11.5, label: "Reading the cart code" },
  { who: "coder", state: "tool", start: 11.5, end: 15, label: "read_file" },
  { who: "coder", state: "thinking", start: 15, end: 17, label: "Finding the rounding error" },
  { who: "coder", state: "tool", start: 17, end: 22.5, label: "edit_file" },
  { who: "tester", state: "tool", start: 23.5, end: 29, label: "run_tests" },
  { who: "tester", state: "thinking", start: 29, end: 30, label: "Reading the results" },
  { who: "reviewer", state: "thinking", start: 25, end: 26.5, label: "Reading the diff" },
  { who: "reviewer", state: "tool", start: 26.5, end: 29.5, label: "review_diff" },
  { who: "reviewer", state: "thinking", start: 29.5, end: 31.2, label: "Writing notes" },
  { who: "docs", state: "thinking", start: 40.6, end: 41.6, label: "Reading the change" },
  { who: "docs", state: "tool", start: 41.6, end: 43.6, label: "update_changelog" },
  { who: "lead", state: "thinking", start: 30.5, end: 33, label: "Checking the change" },
  { who: "lead", state: "waiting", start: 33.5, end: 39.5, label: "Approve the fix?" },
  { who: "lead", state: "tool", start: 40, end: 44, label: "open_pull_request" },
];

const relays: TimingRelay[] = [
  { from: "you", to: "lead", at: 0.2, label: "Fix the cart total bug" },
  { from: "lead", to: "coder", at: 8.6, label: "Fix rounding in cart.ts" },
  { from: "coder", to: "tester", at: 23, label: "Run the cart tests" },
  { from: "coder", to: "reviewer", at: 24.6, label: "Review the rounding fix" },
  { from: "tester", to: "lead", at: 30.2, label: "All 48 tests pass" },
  { from: "reviewer", to: "lead", at: 31.5, label: "Looks good, one nit" },
  { from: "lead", to: "you", at: 33.2, label: "Approve the fix?" },
  { from: "you", to: "lead", at: 39.6, label: "Approved" },
  { from: "lead", to: "docs", at: 40.2, label: "Add it to the changelog" },
  { from: "docs", to: "lead", at: 43.9, label: "Changelog updated" },
  { from: "lead", to: "you", at: 44.4, label: "Pull request #482 is ready" },
];

function still(): boolean {
  if (typeof window === "undefined") return false;
  const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  return query ? query.matches : false;
}

@Component({
  selector: "dz-page",
  imports: [AgentTiming],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-agent-timing
        title="Fix the cart total"
        [participants]="participants"
        [segments]="shown()"
        [relays]="shownRelays()"
        [now]="liveNow()"
        [duration]="DURATION"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly DURATION = DURATION;
  protected readonly participants = participants;

  protected readonly now = signal(0);
  private readonly destroyRef = inject(DestroyRef);
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;

  protected readonly shownNow = computed(() => (this.now() >= DURATION ? DURATION : this.now()));

  // The demo plays the run back, so what is on screen is everything that has happened by `now`.
  protected readonly shown = computed(() =>
    segments
      .filter((segment) => segment.start <= this.shownNow())
      .map((segment) =>
        segment.end !== undefined && segment.end > this.shownNow()
          ? {
              id: segment.id,
              who: segment.who,
              state: segment.state,
              start: segment.start,
              label: segment.label,
            }
          : segment,
      ),
  );

  protected readonly liveNow = computed(() =>
    this.shownNow() >= DURATION ? undefined : this.shownNow(),
  );

  protected readonly shownRelays = computed(() =>
    relays.filter((relay) => relay.at <= this.shownNow()),
  );

  constructor() {
    this.now.set(this.bare ? CAPTURED : still() ? STILL : 0);
    if (this.bare || still() || typeof requestAnimationFrame !== "function") return;
    let frame = 0;
    let clock = { t0: performance.now(), from: 0 };
    const tick = (time: number) => {
      if (this.stopped) return;
      const seconds = clock.from + ((time - clock.t0) / 1000) * SPEED;
      if (seconds >= HOLD) {
        clock = { t0: time, from: 0 };
        this.now.set(0);
      } else {
        this.now.set(Math.min(DURATION, seconds));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    this.destroyRef.onDestroy(() => cancelAnimationFrame(frame));
  }

  protected stop(event: Event): void {
    if (event.isTrusted) this.stopped = true;
  }
}
