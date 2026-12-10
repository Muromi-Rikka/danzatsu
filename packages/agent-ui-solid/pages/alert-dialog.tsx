import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@danzatsu/agent-ui-solid/alert-dialog";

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
            <div style={{ "font-size": "15px", "font-weight": 600 }}>Release 2.8</div>
            <div style={{ "font-size": "13px", opacity: 0.6 }}>12 checks passed · 0 blocking</div>
          </div>
          <AlertDialog>
            <AlertDialogTrigger>Publish release</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Publish release 2.8?</AlertDialogTitle>
                <AlertDialogDescription>
                  Every workspace receives the update as soon as it is published.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction>Publish</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <div style={{ display: "grid", gap: "8px" }}>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>Changes</span>
            <span style={{ opacity: 0.6 }}>6 components</span>
          </div>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>Reviewers</span>
            <span style={{ opacity: 0.6 }}>Mira, Sam</span>
          </div>
        </div>
      </div>
    </div>
  );
}
