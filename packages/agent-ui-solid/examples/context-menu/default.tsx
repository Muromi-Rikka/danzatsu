import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-solid/context-menu";

export default function Example() {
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
          Right-click this area
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>trace.json</ContextMenuLabel>
        <ContextMenuItem>Open</ContextMenuItem>
        <ContextMenuItem>Copy path</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem>Reveal in folder</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
