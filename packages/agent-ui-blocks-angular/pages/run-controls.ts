import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from "@angular/core";
import { RunControls } from "@danzatsu/agent-ui-blocks-angular/run-controls";
import type {
  RunMode,
  RunPermission,
  RunQueueItem,
  RunStatus,
  RunSteer,
} from "@danzatsu/agent-ui-blocks-angular/run-controls";

const PROMPT = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.";

const FIRST_ANSWER = `Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.

Day 2 – Campo de Ourique and the market. Coffee and a pastel at the old bakery on Rua Saraiva de Carvalho, then lunch at the market stalls and a slow afternoon in Estrela park.

Day 3 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, back by train for dinner.

Day 4 – Marvila and the river. Small breweries in old warehouses, the tile museum on the way, and sunset along the river at Cais do Sodré.`;

const THREE_DAYS = `Three days it is – the market moves to Day 1's afternoon.

Day 2 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, the train back in time for dinner.

Day 3 – Marvila and the river. Breweries in old warehouses, the tile museum on the way, and sunset at Cais do Sodré.`;

const PACKING = "Add a packing list for March weather";

const PACKING_ANSWER = `March in Lisbon is mild but changeable – around 17 °C by day, cooler and windy by the river at night.

· A light rain jacket and a warm layer for the evenings
· Shoes with grip – the calçada gets slippery when it's wet
· A small day bag for the Setúbal trip, sunglasses and sunscreen`;

const STEER = "Keep it to three days";

const firstPass = (prompt: string): string =>
  `Here's a first pass at “${prompt.length > 60 ? `${prompt.slice(0, 57)}…` : prompt}”. I'll keep it short and to the point, then you can steer me if it should go a different way – or stop me and pick it up later from where I left off.`;

const tokenize = (text: string): string[] => text.match(/\S+\s*|\s+/g) ?? [];

@Component({
  selector: "dz-page",
  imports: [RunControls],
  styles: [":host { display: contents; }"],
  template: `
    <div (pointerdown)="freeze($event)" (keydown)="freeze($event)">
      <dz-run-controls
        [agent]="agent"
        [prompt]="prompt()"
        [answer]="answer()"
        [status]="status()"
        [steers]="steers()"
        [queue]="queue()"
        [mode]="mode()"
        (onModeChange)="mode.set($event)"
        [permission]="permission()"
        (onPermissionChange)="permission.set($event)"
        [context]="context()"
        [took]="took()"
        (onSend)="send($event)"
        (onSteer)="note($event)"
        (onQueue)="enqueue($event)"
        (onUnqueue)="unqueue($event)"
        (onStop)="status.set('stopped')"
        (onResume)="status.set('running')"
        (onRetry)="retry()"
        (onDismiss)="dismiss()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly agent = { id: "travel", name: "Trip planner" };
  protected readonly prompt = signal<string | undefined>(PROMPT);
  protected readonly answer = signal("");
  protected readonly status = signal<RunStatus>("running");
  protected readonly steers = signal<RunSteer[]>([]);
  protected readonly queue = signal<RunQueueItem[]>([{ id: "q1", text: PACKING }]);
  protected readonly took = signal(0);
  protected readonly mode = signal<RunMode>("act");
  protected readonly permission = signal<RunPermission>("ask");
  protected readonly context = computed(() =>
    Math.min(0.96, 0.34 + this.answer().trim().split(/\s+/).filter(Boolean).length * 0.0021),
  );

  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private tokens: string[] = tokenize(FIRST_ANSWER);
  private target = FIRST_ANSWER;
  private typed = "";
  private started = performance.now();
  private autoplay = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.autoplay = false;
    });

    effect((onCleanup) => {
      if (this.bare || this.status() !== "running") return;
      let timer = 0;
      const step = (): void => {
        const token = this.tokens.shift();
        if (token === undefined) {
          this.took.set((performance.now() - this.started) / 1000);
          this.status.set("done");
          return;
        }
        this.typed += token;
        this.answer.set(this.typed);
        if (
          this.autoplay &&
          this.target === FIRST_ANSWER &&
          this.typed.length > 100 &&
          this.typed.endsWith("\n\n")
        ) {
          this.target = "";
          this.note(STEER);
        }
        timer = window.setTimeout(step, 30 + Math.random() * 40);
      };
      timer = window.setTimeout(step, this.typed ? 60 : 900);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (this.bare || this.status() !== "done" || this.queue().length === 0) return;
      const timer = window.setTimeout(() => {
        const [first, ...rest] = this.queue();
        this.queue.set(rest);
        if (first) this.send(first.text);
      }, 1100);
      onCleanup(() => window.clearTimeout(timer));
    });

    afterNextRender(() => {
      if (this.bare) return;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const cut = FIRST_ANSWER.slice(0, FIRST_ANSWER.indexOf("\n\n") + 2) + THREE_DAYS;
      this.tokens = [];
      this.typed = cut;
      this.answer.set(cut);
      this.steers.set([{ at: cut.length, text: STEER }]);
      this.status.set("done");
    });
  }

  protected freeze(event: Event): void {
    if (event.isTrusted) this.autoplay = false;
  }

  protected note(text: string): void {
    const at = this.typed.length;
    this.steers.update((current) => [...current, { at, text }]);
    this.tokens = tokenize(
      text === STEER
        ? THREE_DAYS
        : ` Noted – ${text.replace(/[.!]+$/, "").toLowerCase()}. ${this.tokens.join("")}`,
    );
  }

  protected send(text: string): void {
    this.target =
      text === PROMPT ? FIRST_ANSWER : text === PACKING ? PACKING_ANSWER : firstPass(text);
    this.tokens = tokenize(this.target);
    this.typed = "";
    this.started = performance.now();
    this.prompt.set(text);
    this.answer.set("");
    this.steers.set([]);
    this.status.set("running");
  }

  protected enqueue(text: string): void {
    this.queue.update((current) => [...current, { id: `q${Date.now()}`, text }]);
  }

  protected unqueue(id: string): void {
    this.queue.update((current) => current.filter((item) => item.id !== id));
  }

  protected retry(): void {
    const prompt = this.prompt();
    if (prompt) this.send(prompt);
  }

  protected dismiss(): void {
    this.tokens = [];
    this.typed = "";
    this.prompt.set(undefined);
    this.answer.set("");
    this.steers.set([]);
    this.status.set("idle");
  }
}
