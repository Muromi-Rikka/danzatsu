import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-solid/context-menu";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "460px" }}>
      <div style={{ "font-size": "15px", "font-weight": 600 }}>Canvas files</div>
      <div style={{ display: "grid", gap: "10px" }}>
        <ContextMenu>
          <ContextMenuTrigger>
            <div
              style={{
                border: "1px solid rgba(0, 0, 0, 0.12)",
                "border-radius": "10px",
                padding: "12px 14px",
                display: "flex",
                "justify-content": "space-between",
              }}
            >
              <span style={{ "font-size": "14px" }}>trace.json</span>
              <span style={{ "font-size": "13px", opacity: 0.6 }}>18 KB</span>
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
            border: "1px dashed rgba(0, 0, 0, 0.2)",
            "border-radius": "10px",
            padding: "18px 14px",
            "font-size": "13px",
            opacity: 0.6,
          }}
        >
          Right-click a file for its actions.
        </div>
      </div>
    </div>
  );
}
