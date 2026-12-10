import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-angular/chat-composer";
import "../../../packages/site/src/pages/chat-composer.css";

@Component({
  selector: "dz-page",
  imports: [ChatComposer],
  template: `<div class="ccc-demo"><dz-chat-composer /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
