import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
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
    CommandSeparator,
  ],
  template: `
    <dz-command defaultValue="build">
      <dz-command-input
        ariaLabel="Command search"
        placeholder="Type a command or search"
      ></dz-command-input>
      <dz-command-list>
        <dz-command-group>
          <dz-command-item value="build">
            Build the project
            <dz-command-shortcut>⌘B</dz-command-shortcut>
          </dz-command-item>
          <dz-command-item value="deploy" [disabled]="true">
            Deploy to production
            <dz-command-shortcut>⌘D</dz-command-shortcut>
          </dz-command-item>
        </dz-command-group>
        <dz-command-separator></dz-command-separator>
        <dz-command-group>
          <dz-command-item value="history">Show command history</dz-command-item>
        </dz-command-group>
      </dz-command-list>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
