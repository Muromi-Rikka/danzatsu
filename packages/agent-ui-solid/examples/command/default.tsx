import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@danzatsu/agent-ui-solid/command";

export default function Example() {
  return (
    <Command>
      <CommandInput aria-label="Command search" placeholder="Type a command or search" />
      <CommandList>
        <CommandGroup>
          <CommandItem value="install">
            Install dependencies
            <CommandShortcut>⌘I</CommandShortcut>
          </CommandItem>
          <CommandItem value="build">
            Build the project
            <CommandShortcut>⌘B</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandEmpty>No commands found.</CommandEmpty>
      </CommandList>
    </Command>
  );
}
