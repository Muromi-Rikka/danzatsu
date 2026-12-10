import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui/drawer";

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
        <div style={{ fontSize: 15, fontWeight: 600 }}>Recent runs</div>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
            <span>#142 · checkout agent</span>
            <span style={{ opacity: 0.6 }}>running</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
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
            <div style={{ display: "grid", gap: 10, padding: "0 24px", fontSize: 14 }}>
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
