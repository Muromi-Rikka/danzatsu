import { createSignal } from "solid-js";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@danzatsu/agent-ui-solid/menubar";

export default function Example() {
  const [showSidebar, setShowSidebar] = createSignal(true);
  return (
    <Menubar>
      <MenubarMenu>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarCheckboxItem
            value="sidebar"
            checked={showSidebar()}
            onCheckedChange={(checked) => setShowSidebar(checked)}
          >
            Show sidebar
          </MenubarCheckboxItem>
          <MenubarSeparator />
          <MenubarItem variant="destructive">Reset layout</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}
