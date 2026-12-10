import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@danzatsu/agent-ui-angular/command";

@Component({
  selector: "dz-example",
  imports: [
    Command,
    CommandInput,
    CommandList,
    CommandGroup,
    CommandItem,
    CommandShortcut,
    CommandEmpty,
  ],
  template: `
    <dz-command>
      <dz-command-input
        ariaLabel="Command search"
        placeholder="Type a command or search"
      ></dz-command-input>
      <dz-command-list>
        <dz-command-group>
          <dz-command-item value="install">
            Install dependencies
            <dz-command-shortcut>⌘I</dz-command-shortcut>
          </dz-command-item>
          <dz-command-item value="build">
            Build the project
            <dz-command-shortcut>⌘B</dz-command-shortcut>
          </dz-command-item>
        </dz-command-group>
        <dz-command-empty>No commands found.</dz-command-empty>
      </dz-command-list>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
