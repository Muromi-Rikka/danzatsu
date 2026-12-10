import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-angular/resizable";

@Component({
  selector: "dz-example",
  imports: [ResizablePanelGroup, ResizablePanel, ResizableHandle],
  template: `
    <div style="width: 100%; max-width: 560px; height: 260px">
      <dz-resizable-panel-group direction="vertical">
        <dz-resizable-panel [defaultSize]="35" [minSize]="15">
          <div
            style="display: grid; place-items: center; height: 100%; padding: 12px; background: #fafafa; color: #18181b; font-size: 13px"
          >
            Tool output
          </div>
        </dz-resizable-panel>
        <dz-resizable-handle [withHandle]="true" />
        <dz-resizable-panel [defaultSize]="65" [collapsible]="true" [collapsedSize]="6">
          <div
            style="display: grid; place-items: center; height: 100%; padding: 12px; background: #fafafa; color: #18181b; font-size: 13px"
          >
            Terminal (collapsible)
          </div>
        </dz-resizable-panel>
      </dz-resizable-panel-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
