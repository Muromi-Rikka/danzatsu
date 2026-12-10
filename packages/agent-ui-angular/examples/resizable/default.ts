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
    <div style="width: 100%; max-width: 560px; height: 240px">
      <dz-resizable-panel-group>
        <dz-resizable-panel [defaultSize]="30">
          <div
            style="display: grid; place-items: center; height: 100%; background: #f4f4f5; color: #18181b; font-size: 13px"
          >
            Files
          </div>
        </dz-resizable-panel>
        <dz-resizable-handle [withHandle]="true" />
        <dz-resizable-panel [defaultSize]="70">
          <div
            style="display: grid; place-items: center; height: 100%; background: #f4f4f5; color: #18181b; font-size: 13px"
          >
            Preview
          </div>
        </dz-resizable-panel>
      </dz-resizable-panel-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
