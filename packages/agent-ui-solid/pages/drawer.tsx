import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-solid/drawer";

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
        <div style={{ "font-size": "15px", "font-weight": 600 }}>Recent runs</div>
        <div style={{ display: "grid", gap: "10px" }}>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>#142 · checkout agent</span>
            <span style={{ opacity: 0.6 }}>running</span>
          </div>
          <div style={{ display: "flex", "justify-content": "space-between", "font-size": "14px" }}>
            <span>#141 · docs agent</span>
            <span style={{ opacity: 0.6 }}>passed</span>
          </div>
        </div>
        <Drawer>
          <DrawerTrigger>Browse all runs</DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>All runs</DrawerTitle>
              <DrawerDescription>Drag the sheet up for older activity.</DrawerDescription>
            </DrawerHeader>
            <div style={{ display: "grid", gap: "10px", padding: "0 24px", "font-size": "14px" }}>
              <span>#140 · release checks</span>
              <span>#139 · docs agent</span>
              <span>#138 · checkout agent</span>
            </div>
            <DrawerFooter>
              <DrawerClose>Close</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}
