import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-angular/message-actions";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

@Component({
  selector: "dz-example",
  imports: [MessageActions, MessageText],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 520px">
      <dz-message-text [version]="version()">{{ versions[version()] }}</dz-message-text>
      <dz-message-actions
        [text]="versions[version()]"
        [versions]="count()"
        [version]="version()"
        [regenerating]="writing()"
        (onVersionChange)="version.set($event)"
        (onRegenerate)="regenerate()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly versions = VERSIONS;
  protected readonly version = signal(0);
  protected readonly count = signal(1);
  protected readonly writing = signal(false);
  private timer: number | undefined;

  protected regenerate(): void {
    if (this.writing()) return;
    this.writing.set(true);
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.writing.set(false);
      const next = Math.min(this.versions.length, this.count() + 1);
      this.count.set(next);
      this.version.set(next - 1);
    }, 1200);
  }

  ngOnDestroy(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer);
  }
}
