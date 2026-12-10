import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-angular/resizable";

@Component({
  selector: "dz-page",
  imports: [ResizablePanelGroup, ResizablePanel, ResizableHandle],
  template: `
    <div
      style="width: 100%; max-width: 760px; height: 420px; border: 1px solid var(--dz-border, #e5e5e5); border-radius: 10px; overflow: hidden"
    >
      <dz-resizable-panel-group>
        <dz-resizable-panel [defaultSize]="32" [minSize]="18">
          <div
            style="display: grid; align-content: start; gap: 8px; height: 100%; padding: 16px; font-size: 13px; background: var(--dz-subtle, #fafafa)"
          >
            <span style="font-weight: 600; margin-bottom: 4px">Changed files</span>
            @for (file of files; track file[0]) {
              <div
                style="display: flex; justify-content: space-between; gap: 12px; color: var(--dz-muted, #52525b)"
              >
                <span>{{ file[0] }}</span>
                <span>{{ file[1] }}</span>
              </div>
            }
          </div>
        </dz-resizable-panel>
        <dz-resizable-handle [withHandle]="true" />
        <dz-resizable-panel [defaultSize]="68">
          <div
            style="display: grid; align-content: start; gap: 8px; height: 100%; padding: 16px; font-size: 13px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            <span style="color: var(--dz-muted, #71717a)">migration_0042.sql</span>
            <span>+ create table accounts (</span>
            <span>+ &nbsp;&nbsp;id uuid primary key,</span>
            <span>+ &nbsp;&nbsp;email text not null unique,</span>
            <span>+ &nbsp;&nbsp;created_at timestamptz not null</span>
            <span>+ );</span>
            <span> </span>
            <span style="color: var(--dz-muted, #71717a)">
              Drag the handle, or focus it and press an arrow key.
            </span>
          </div>
        </dz-resizable-panel>
      </dz-resizable-panel-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly files: readonly (readonly [string, string])[] = [
    ["migration_0042.sql", "+214"],
    ["users.ts", "+38 −12"],
    ["accounts.ts", "+61 −4"],
    ["README.md", "+9"],
    ["schema.sql", "+17 −2"],
  ];
}
