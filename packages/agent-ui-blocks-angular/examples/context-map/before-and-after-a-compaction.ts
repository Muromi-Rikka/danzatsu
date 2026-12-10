import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ContextMap } from "@danzatsu/agent-ui-blocks-angular/context-map";
import type {
  ContextBlock,
  ContextCompactionState,
} from "@danzatsu/agent-ui-blocks-angular/context-map";

const BEFORE: ContextBlock[] = [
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
  {
    id: "spec",
    label: "checkout.spec.ts",
    kind: "file",
    tokens: 8200,
    detail: "Read at 0:09",
  },
  {
    id: "payment",
    label: "payment.ts",
    kind: "file",
    tokens: 17_600,
    detail: "Read at 0:24",
  },
  {
    id: "chat",
    label: "Chat",
    kind: "chat",
    tokens: 123_000,
    detail: "41 turns with you and the agent",
  },
  {
    id: "run1",
    label: "Test run · 20×",
    kind: "result",
    tokens: 22_400,
    detail: "18 passed, 2 failed",
  },
  {
    id: "search",
    label: "Search results",
    kind: "result",
    tokens: 15_600,
    detail: '"confirmPayment" in 14 files',
  },
  {
    id: "run2",
    label: "Test run · 20×",
    kind: "result",
    tokens: 21_200,
    detail: "20 passed",
  },
];

const AFTER: ContextBlock[] = [
  ...BEFORE.slice(0, 5),
  {
    id: "summary",
    label: "Summary",
    kind: "summary",
    tokens: 8600,
    detail: "The chat and old tool results, squeezed",
  },
  {
    id: "chat2",
    label: "Chat",
    kind: "chat",
    tokens: 5400,
    detail: "Since the summary",
  },
];

const COMPACTION: ContextCompactionState = {
  before: BEFORE,
  summarized: ["chat", "run1", "run2"],
  dropped: ["search"],
  summary: "summary",
};

@Component({
  selector: "dz-example",
  imports: [ContextMap],
  template: `<dz-context-map [blocks]="blocks" [limit]="limit" [compaction]="compaction" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly blocks = AFTER;
  protected readonly limit = 200_000;
  protected readonly compaction = COMPACTION;
}
