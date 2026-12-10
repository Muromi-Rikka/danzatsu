import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ContextCompaction } from "@danzatsu/agent-ui-blocks-angular/context-compaction";
import type { ContextEntry } from "@danzatsu/agent-ui-blocks-angular/context-compaction";

const ENTRIES: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  { id: "tools", kind: "tools", label: "14 tools", tokens: 9800, total: 14 },
  {
    id: "sum1",
    kind: "summary",
    label: "Earlier work",
    tokens: 4400,
    before: 146_200,
    count: 12,
  },
  { id: "u2", kind: "user", label: "Nice. Round the tax line the same way?", tokens: 300 },
  { id: "a5", kind: "assistant", label: "On it – the tax sits in its own file", tokens: 700 },
  { id: "f4", kind: "file", label: "src/cart/tax.ts", tokens: 12_200 },
  { id: "t6", kind: "tool", label: "edit_file · tax.ts", tokens: 5600 },
];

@Component({
  selector: "dz-example",
  imports: [ContextCompaction],
  template: `
    <dz-context-compaction
      [entries]="entries"
      [limit]="limit"
      title="Fix the cart total"
      model="Qwen 4 Pro"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly entries = ENTRIES;
  protected readonly limit = 200_000;
}
