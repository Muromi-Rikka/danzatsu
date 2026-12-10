import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui/dropdown-menu";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 460 }}>
      <div
        style={{
          border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
          borderRadius: 12,
          padding: 20,
          display: "grid",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Runs</div>
            <div style={{ fontSize: 13, opacity: 0.6 }}>142 total · 3 waiting</div>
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
        <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
          <span>#142 · checkout agent · running</span>
          <span>#141 · docs agent · passed</span>
          <span>#140 · release checks · passed</span>
        </div>
      </div>
    </div>
  );
}
