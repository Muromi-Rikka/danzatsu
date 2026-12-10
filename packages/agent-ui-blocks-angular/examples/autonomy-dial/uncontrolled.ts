import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AutonomyDial } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";
import type { AgentAction, AutonomyLevel } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";

const ACTIONS: AgentAction[] = [
  { id: "read", label: "Read files and docs", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", risk: "destructive" },
];

const LEVEL_WORD: Record<AutonomyLevel, string> = {
  0: "Always ask",
  1: "If risky",
  2: "Full auto",
};

@Component({
  selector: "dz-example",
  imports: [AutonomyDial],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-autonomy-dial
        title="Sales agent"
        [actions]="actions"
        [defaultLevel]="defaultLevel"
        [defaultPinned]="defaultPinned"
        (onLevelChange)="setLevel($event)"
        (onPinnedChange)="setPinned($event)"
      />
      <span>
        Saved: {{ levelWord[saved().level] }} · locked
        {{ saved().pinned.length > 0 ? saved().pinned.join(", ") : "nothing yet" }}
      </span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly actions = ACTIONS;
  protected readonly defaultLevel: AutonomyLevel = 0;
  protected readonly defaultPinned = ["spend"];
  protected readonly levelWord = LEVEL_WORD;
  protected readonly saved = signal<{ level: AutonomyLevel; pinned: string[] }>({
    level: 0,
    pinned: ["spend"],
  });

  protected setLevel(level: AutonomyLevel): void {
    this.saved.update((current) => ({ ...current, level }));
  }

  protected setPinned(pinned: string[]): void {
    this.saved.update((current) => ({ ...current, pinned }));
  }
}
