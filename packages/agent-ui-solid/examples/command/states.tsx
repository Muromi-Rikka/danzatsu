import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@danzatsu/agent-ui-solid/command";

export default function Example() {
  return (
    <Command defaultValue="build">
      <CommandInput aria-label="Command search" placeholder="Type a command or search" />
      <CommandList>
        <CommandGroup>
          <CommandItem value="build">
            Build the project
            <CommandShortcut>⌘B</CommandShortcut>
          </CommandItem>
          <CommandItem value="deploy" disabled>
            Deploy to production
            <CommandShortcut>⌘D</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup>
          <CommandItem value="history">Show command history</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
