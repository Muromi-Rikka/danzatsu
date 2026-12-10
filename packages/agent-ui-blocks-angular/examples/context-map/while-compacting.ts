import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ContextMap } from "@danzatsu/agent-ui-blocks-angular/context-map";
import type { ContextBlock } from "@danzatsu/agent-ui-blocks-angular/context-map";

const BLOCKS: ContextBlock[] = [
  {
    id: "system",
    label: "System prompt",
    kind: "system",
    tokens: 6200,
    detail: "Coding agent instructions and repo rules",
  },
  {
    id: "tools",
    label: "Tool definitions",
    kind: "tools",
    tokens: 14_800,
    items: [{ label: "GitHub" }, { label: "Terminal" }, { label: "Search" }],
  },
  {
    id: "memory",
    label: "Project memory",
    kind: "memory",
    tokens: 9400,
    detail: "Notes from earlier sessions in this repo",
  },
  { id: "spec", label: "checkout.spec.ts", kind: "file", tokens: 8200, detail: "Read at 0:09" },
  { id: "payment", label: "payment.ts", kind: "file", tokens: 17_600, detail: "Read at 0:24" },
  {
    id: "chat",
    label: "Chat",
    kind: "chat",
    tokens: 108_000,
    detail: "41 turns with you and the agent",
  },
  {
    id: "run1",
    label: "Test run · 20×",
    kind: "result",
    tokens: 31_200,
    detail: "18 passed, 2 failed",
  },
  {
    id: "search",
    label: "Search results",
    kind: "result",
    tokens: 15_600,
    detail: '"confirmPayment" in 14 files',
  },
];

@Component({
  selector: "dz-example",
  imports: [ContextMap],
  template: `<dz-context-map [blocks]="blocks" [limit]="limit" status="Compacting" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly blocks = BLOCKS;
  protected readonly limit = 200_000;
}
