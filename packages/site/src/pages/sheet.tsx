import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui/sheet";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 460 }}>
      <div
        style={{
          border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
          borderRadius: 12,
          padding: 20,
          display: "grid",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Workspace settings</div>
            <div style={{ fontSize: 13, opacity: 0.6 }}>Notifications, members and billing</div>
          </div>
          <Sheet>
            <SheetTrigger>Open settings</SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Workspace settings</SheetTitle>
                <SheetDescription>Review the options that affect the whole team.</SheetDescription>
              </SheetHeader>
              <div style={{ display: "grid", gap: 12, padding: "0 24px", fontSize: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Run notifications</span>
                  <span style={{ opacity: 0.6 }}>Mentions only</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Retention</span>
                  <span style={{ opacity: 0.6 }}>90 days</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Plan</span>
                  <span style={{ opacity: 0.6 }}>Team</span>
                </div>
              </div>
              <SheetFooter>
                <SheetClose>Done</SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
        <div style={{ fontSize: 14, opacity: 0.6 }}>
          Changes apply to every member of Acme workspace.
        </div>
      </div>
    </div>
  );
}
