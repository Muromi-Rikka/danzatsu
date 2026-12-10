import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@danzatsu/agent-ui-angular/command";

@Component({
  selector: "dz-page",
  imports: [
    Command,
    CommandInput,
    CommandList,
    CommandGroup,
    CommandItem,
    CommandShortcut,
    CommandSeparator,
    CommandEmpty,
  ],
  template: `
    <div style="width: 100%; max-width: 440px">
      <dz-command>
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
            <dz-command-item value="test">
              Run the test suite
              <dz-command-shortcut>⌘T</dz-command-shortcut>
            </dz-command-item>
            <dz-command-item value="deploy" [disabled]="true">
              Deploy to production
              <dz-command-shortcut>⌘D</dz-command-shortcut>
            </dz-command-item>
          </dz-command-group>
          <dz-command-separator></dz-command-separator>
          <dz-command-group>
            <dz-command-item value="history">Show command history</dz-command-item>
            <dz-command-item value="clear">Clear the run cache</dz-command-item>
          </dz-command-group>
          <dz-command-empty>No commands found.</dz-command-empty>
        </dz-command-list>
      </dz-command>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
