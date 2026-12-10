import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-solid/dialog";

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
            <div style={{ "font-size": "15px", "font-weight": 600 }}>Acme workspace</div>
            <div style={{ "font-size": "13px", opacity: 0.6 }}>12 members · private</div>
          </div>
          <Dialog>
            <DialogTrigger>Edit workspace</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit workspace</DialogTitle>
                <DialogDescription>
                  The display name is shown in the sidebar, notifications and shared links.
                </DialogDescription>
              </DialogHeader>
              <div style={{ display: "grid", gap: "10px", padding: "0 24px" }}>
                <div style={{ display: "grid", gap: "4px" }}>
                  <span style={{ "font-size": "13px", "font-weight": 500 }}>Display name</span>
                  <span style={{ "font-size": "14px", opacity: 0.65 }}>Acme workspace</span>
                </div>
                <div style={{ display: "grid", gap: "4px" }}>
                  <span style={{ "font-size": "13px", "font-weight": 500 }}>Visibility</span>
                  <span style={{ "font-size": "14px", opacity: 0.65 }}>
                    Private — only invited members can open it.
                  </span>
                </div>
              </div>
              <DialogFooter>
                <DialogClose>Cancel</DialogClose>
                <DialogClose>Save changes</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <div style={{ display: "grid", gap: "8px" }}>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>Reviews</span>
            <span style={{ opacity: 0.6 }}>3 pending</span>
          </div>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>Runs</span>
            <span style={{ opacity: 0.6 }}>142 this week</span>
          </div>
        </div>
      </div>
    </div>
  );
}
