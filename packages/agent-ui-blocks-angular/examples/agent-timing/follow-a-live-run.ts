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

const DURATION = 46;
const HOLD = 55.6;
const SPEED = 3;

const PARTICIPANTS: TimingParticipant[] = [
  { id: "you", name: "You", kind: "person" },
  { id: "lead", name: "Lead" },
  { id: "coder", name: "Coder" },
  { id: "tester", name: "Tester" },
  { id: "reviewer", name: "Reviewer" },
  { id: "docs", name: "Docs" },
];

const SEGMENTS: TimingSegment[] = [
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

const RELAYS: TimingRelay[] = [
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

/** The run plays back at 3×; a step stays open until its end is reached. */
@Component({
  selector: "dz-example",
  imports: [AgentTiming],
  template: `
    <dz-agent-timing
      title="Fix the cart total"
      [participants]="participants"
      [segments]="segments()"
      [relays]="relays()"
      [now]="liveNow()"
      [duration]="DURATION"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly DURATION = DURATION;
  protected readonly participants = PARTICIPANTS;

  protected readonly now = signal(0);

  protected readonly segments = computed(() =>
    SEGMENTS.filter((segment) => segment.start <= this.now()).map((segment) =>
      segment.end !== undefined && segment.end > this.now()
        ? { ...segment, end: undefined }
        : segment,
    ),
  );

  protected readonly liveNow = computed(() => (this.now() >= DURATION ? undefined : this.now()));

  protected readonly relays = computed(() => RELAYS.filter((relay) => relay.at <= this.now()));

  constructor() {
    if (typeof requestAnimationFrame !== "function") return;
    const destroyRef = inject(DestroyRef);
    let frame = 0;
    const started = performance.now();
    const tick = (time: number) => {
      const seconds = ((time - started) / 1000) * SPEED;
      this.now.set(Math.min(DURATION, seconds % HOLD));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    destroyRef.onDestroy(() => cancelAnimationFrame(frame));
  }
}
