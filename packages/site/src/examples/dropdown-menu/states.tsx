import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui/dropdown-menu";

export default function Example() {
  const [hideDone, setHideDone] = useState(true);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>View options</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel inset>Run list</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          value="hide-done"
          checked={hideDone}
          onCheckedChange={(checked) => setHideDone(checked)}
        >
          Hide completed runs
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          Delete all runs
          <DropdownMenuShortcut>⌘⌫</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
