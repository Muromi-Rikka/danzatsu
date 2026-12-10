import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui/context-menu";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 460 }}>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Canvas files</div>
      <div style={{ display: "grid", gap: 10 }}>
        <ContextMenu>
          <ContextMenuTrigger>
            <div
              style={{
                border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
                borderRadius: 10,
                padding: "12px 14px",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span style={{ fontSize: 14 }}>trace.json</span>
              <span style={{ fontSize: 13, opacity: 0.6 }}>18 KB</span>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuLabel>trace.json</ContextMenuLabel>
            <ContextMenuItem>Open</ContextMenuItem>
            <ContextMenuItem>Copy path</ContextMenuItem>
            <ContextMenuItem>Duplicate</ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive">Delete file</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        <div
          style={{
            border: "1px dashed var(--dz-border-strong, rgba(0, 0, 0, 0.2))",
            borderRadius: 10,
            padding: "18px 14px",
            fontSize: 13,
            opacity: 0.6,
          }}
        >
          Right-click a file for its actions.
        </div>
      </div>
    </div>
  );
}
