import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { asksFirst, AutonomyDial } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";
import type { AgentAction, AutonomyLevel } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";

const ACTIONS: AgentAction[] = [
  { id: "read", label: "Read files and docs", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", risk: "destructive" },
];

const SEND = ACTIONS.find((action) => action.id === "send") ?? ACTIONS[0]!;

@Component({
  selector: "dz-example",
  imports: [AutonomyDial],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-autonomy-dial
        title="Sales agent"
        [actions]="actions"
        [level]="level()"
        (onLevelChange)="setLevel($event)"
        [pinned]="pinned()"
        (onPinnedChange)="setPinned($event)"
      />
      <div style="display: grid; gap: 6px">
        <span>
          Run-time check · “Send emails”:
          {{ asks() ? "asks you first" : "runs straight away" }}
        </span>
        <button type="button" (click)="run()">Run “Send emails”</button>
        @if (outcome(); as text) {
          <span>{{ text }}</span>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly actions = ACTIONS;
  protected readonly level = signal<AutonomyLevel>(1);
  protected readonly pinned = signal<string[]>(["spend"]);
  protected readonly outcome = signal<string | null>(null);
  protected readonly asks = computed(() => asksFirst(SEND, this.level(), this.pinned()));

  protected setLevel(level: AutonomyLevel): void {
    this.level.set(level);
  }

  protected setPinned(pinned: string[]): void {
    this.pinned.set(pinned);
  }

  protected run(): void {
    this.outcome.set(
      this.asks() ? "Paused – waiting for your approval." : "Ran – no approval needed.",
    );
  }
}
