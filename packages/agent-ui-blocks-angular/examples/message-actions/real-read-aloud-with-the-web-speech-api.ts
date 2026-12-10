import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { MessageActions } from "@danzatsu/agent-ui-blocks-angular/message-actions";
import type { MessageActionKey } from "@danzatsu/agent-ui-blocks-angular/message-actions";

const TEXT =
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.";

@Component({
  selector: "dz-example",
  imports: [MessageActions],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 520px">
      <p style="display: block; max-width: 480px">{{ text }}</p>
      <dz-message-actions
        [text]="text"
        [actions]="actions"
        [speaking]="speaking()"
        (onSpeak)="onSpeak($event)"
      />
      <p>
        {{ speaking() ? "Reading aloud… click the speaker to stop." : "Read aloud" }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly text = TEXT;
  protected readonly actions: MessageActionKey[] = ["copy", "speak"];
  protected readonly speaking = signal(false);
  private timer: number | undefined;

  protected onSpeak(play: boolean): void {
    if (this.timer !== undefined) {
      window.clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.speaking.set(play);
    if (!play) return;
    // Mirrors the utterance's onend: the bar settles once reading finishes.
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.speaking.set(false);
    }, 4200);
  }

  ngOnDestroy(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer);
  }
}
