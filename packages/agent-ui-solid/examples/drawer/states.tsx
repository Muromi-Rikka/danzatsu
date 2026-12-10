import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-solid/drawer";

export default function Example() {
  return (
    <Drawer side="left">
      <DrawerTrigger>Open run details</DrawerTrigger>
      <DrawerContent side="left">
        <DrawerHandle aria-label="Resize drawer" />
        <DrawerHeader>
          <DrawerTitle>Run details</DrawerTitle>
          <DrawerDescription>Drag the handle to widen this panel.</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <DrawerClose>Close</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
