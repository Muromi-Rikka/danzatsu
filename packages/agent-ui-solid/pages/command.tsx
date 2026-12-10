import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@danzatsu/agent-ui-solid/command";

export default function Page() {
  return (
    <div style={{ width: "100%", "max-width": "440px" }}>
      <Command>
        <CommandInput aria-label="Command search" placeholder="Type a command or search" />
        <CommandList>
          <CommandGroup>
            <CommandItem value="build">
              Build the project
              <CommandShortcut>⌘B</CommandShortcut>
            </CommandItem>
            <CommandItem value="test">
              Run the test suite
              <CommandShortcut>⌘T</CommandShortcut>
            </CommandItem>
            <CommandItem value="deploy" disabled>
              Deploy to production
              <CommandShortcut>⌘D</CommandShortcut>
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup>
            <CommandItem value="history">Show command history</CommandItem>
            <CommandItem value="clear">Clear the run cache</CommandItem>
          </CommandGroup>
          <CommandEmpty>No commands found.</CommandEmpty>
        </CommandList>
      </Command>
    </div>
  );
}
