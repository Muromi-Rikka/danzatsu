import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui-solid/sheet";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "460px" }}>
      <div
        style={{
          border: "1px solid rgba(0, 0, 0, 0.12)",
          "border-radius": "12px",
          padding: "20px",
          display: "grid",
          gap: "14px",
        }}
      >
        <div
          style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}
        >
          <div>
            <div style={{ "font-size": "15px", "font-weight": 600 }}>Workspace settings</div>
            <div style={{ "font-size": "13px", opacity: 0.6 }}>
              Notifications, members and billing
            </div>
          </div>
          <Sheet>
            <SheetTrigger>Open settings</SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Workspace settings</SheetTitle>
                <SheetDescription>Review the options that affect the whole team.</SheetDescription>
              </SheetHeader>
              <div style={{ display: "grid", gap: "12px", padding: "0 24px", "font-size": "14px" }}>
                <div style={{ display: "flex", "justify-content": "space-between" }}>
                  <span>Run notifications</span>
                  <span style={{ opacity: 0.6 }}>Mentions only</span>
                </div>
                <div style={{ display: "flex", "justify-content": "space-between" }}>
                  <span>Retention</span>
                  <span style={{ opacity: 0.6 }}>90 days</span>
                </div>
                <div style={{ display: "flex", "justify-content": "space-between" }}>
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
        <div style={{ "font-size": "14px", opacity: 0.6 }}>
          Changes apply to every member of Acme workspace.
        </div>
      </div>
    </div>
  );
}
