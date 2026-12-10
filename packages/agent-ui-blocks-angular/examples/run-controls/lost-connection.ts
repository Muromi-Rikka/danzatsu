import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { RunControls } from "@danzatsu/agent-ui-blocks-angular/run-controls";
import type { RunStatus } from "@danzatsu/agent-ui-blocks-angular/run-controls";

const PROMPT = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.";

const ANSWER = `Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.

Day 2 – Campo de Ourique and the market. Coffee and a pastel at the old bakery on Rua Saraiva de Carvalho, then lunch at the market stalls and a slow afternoon in Estrela park.

Day 3 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to see the dolphins in the Sado estuary, back by train for dinner.

Day 4 – Marvila and the river. Small breweries in old warehouses, the tile museum on the way, and sunset along the river at Cais do Sodré.`;

const CUT = ANSWER.indexOf("Day 3");
const WORDS = ANSWER.match(/\S+\s*/g) ?? [];
const START = (ANSWER.slice(0, CUT).match(/\S+\s*/g) ?? []).length;

@Component({
  selector: "dz-example",
  imports: [RunControls],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 560px">
      <dz-run-controls
        [agent]="agent"
        [prompt]="prompt"
        [answer]="text()"
        [status]="status()"
        [took]="status() === 'done' ? 6.4 : undefined"
        (onResume)="status.set('running')"
        (onRetry)="retry()"
        (onStop)="status.set('stopped')"
        (onDismiss)="status.set('idle')"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly prompt = PROMPT;
  protected readonly agent = { id: "travel", name: "Trip planner" };
  protected readonly words = signal(START);
  protected readonly status = signal<RunStatus>("error");
  protected readonly text = computed(() => WORDS.slice(0, this.words()).join(""));

  constructor() {
    effect((onCleanup) => {
      const status = this.status();
      const words = this.words();
      if (status !== "running") return;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, words + 3);
        this.words.set(next);
        if (next >= WORDS.length) this.status.set("done");
      }, 60);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected retry(): void {
    this.words.set(START);
    this.status.set("running");
  }
}
