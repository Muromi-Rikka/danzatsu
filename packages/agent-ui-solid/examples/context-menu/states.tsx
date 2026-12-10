import { createSignal } from "solid-js";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-solid/context-menu";

export default function Example() {
  const [showGrid, setShowGrid] = createSignal(false);
  return (
    <ContextMenu>
      <ContextMenuTrigger>
        <div
          style={{
            border: "1px dashed rgba(0, 0, 0, 0.24)",
            "border-radius": "8px",
            padding: "18px 20px",
          }}
        >
          Right-click for canvas options
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel inset>Canvas</ContextMenuLabel>
        <ContextMenuCheckboxItem
          value="grid"
          checked={showGrid()}
          onCheckedChange={(checked) => setShowGrid(checked)}
        >
          Show grid
        </ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive">Clear canvas</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
