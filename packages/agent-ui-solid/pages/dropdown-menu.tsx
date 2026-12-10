import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-solid/dropdown-menu";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "460px" }}>
      <div
        style={{
          border: "1px solid rgba(0, 0, 0, 0.12)",
          "border-radius": "12px",
          padding: "20px",
          display: "grid",
          gap: "12px",
        }}
      >
        <div
          style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}
        >
          <div>
            <div style={{ "font-size": "15px", "font-weight": 600 }}>Runs</div>
            <div style={{ "font-size": "13px", opacity: 0.6 }}>142 total · 3 waiting</div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Run 142</DropdownMenuLabel>
              <DropdownMenuItem>
                Rerun
                <DropdownMenuShortcut>R</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem>Copy run ID</DropdownMenuItem>
              <DropdownMenuItem>Open trace</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">Delete run</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div style={{ display: "grid", gap: "8px", "font-size": "14px" }}>
          <span>#142 · checkout agent · running</span>
          <span>#141 · docs agent · passed</span>
          <span>#140 · release checks · passed</span>
        </div>
      </div>
    </div>
  );
}
