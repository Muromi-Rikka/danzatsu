import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui/dialog";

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
            <div style={{ fontSize: 15, fontWeight: 600 }}>Acme workspace</div>
            <div style={{ fontSize: 13, opacity: 0.6 }}>12 members · private</div>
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
              <div style={{ display: "grid", gap: 10, padding: "0 24px" }}>
                <div style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>Display name</span>
                  <span style={{ fontSize: 14, opacity: 0.65 }}>Acme workspace</span>
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>Visibility</span>
                  <span style={{ fontSize: 14, opacity: 0.65 }}>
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
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
            <span>Reviews</span>
            <span style={{ opacity: 0.6 }}>3 pending</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
            <span>Runs</span>
            <span style={{ opacity: 0.6 }}>142 this week</span>
          </div>
        </div>
      </div>
    </div>
  );
}
