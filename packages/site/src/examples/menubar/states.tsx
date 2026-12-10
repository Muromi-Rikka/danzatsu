import { useState } from "react";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@danzatsu/agent-ui/menubar";

export default function Example() {
  const [showSidebar, setShowSidebar] = useState(true);
  return (
    <Menubar>
      <MenubarMenu>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarCheckboxItem
            value="sidebar"
            checked={showSidebar}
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
