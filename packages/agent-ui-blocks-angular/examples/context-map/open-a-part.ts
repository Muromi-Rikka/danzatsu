import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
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
  { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
  { id: "memory", label: "Project memory", kind: "memory", tokens: 9400 },
  { id: "spec", label: "checkout.spec.ts", kind: "file", tokens: 8200, detail: "Read at 0:09" },
  { id: "payment", label: "payment.ts", kind: "file", tokens: 17_600, detail: "Read at 0:24" },
  { id: "chat", label: "Chat", kind: "chat", tokens: 62_000, detail: "41 turns" },
  { id: "run1", label: "Test run · 20×", kind: "result", tokens: 22_400, detail: "18 passed" },
  { id: "run2", label: "Test run · 20×", kind: "result", tokens: 21_200, detail: "20 passed" },
];

@Component({
  selector: "dz-example",
  imports: [ContextMap],
  template: `
    <div style="display: grid; gap: 8px; width: 100%; max-width: 720px">
      <dz-context-map [blocks]="blocks" [limit]="limit" (onSelect)="selected.set($event)" />
      <p style="display: flex; gap: 6px; padding: 0 2px">
        {{
          selected()
            ? selected()!.label +
              " · " +
              selected()!.tokens.toLocaleString() +
              " tokens · " +
              selected()!.kind
            : "Click a tile to open its part"
        }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly blocks = BLOCKS;
  protected readonly limit = 200_000;
  protected readonly selected = signal<ContextBlock | null>(null);
}
