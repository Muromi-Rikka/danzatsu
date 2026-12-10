import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
} from "@danzatsu/agent-ui-angular/avatar";

@Component({
  selector: "dz-example",
  imports: [Avatar, AvatarBadge, AvatarFallback, AvatarGroup],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 520px">
      <div style="display: flex; align-items: center; gap: 12px">
        <dz-avatar size="lg" ariaLabel="Ada Lovelace">
          <dz-avatar-fallback>AL</dz-avatar-fallback>
          <dz-avatar-badge />
        </dz-avatar>
        <div style="display: grid; gap: 2px">
          <span style="font-size: 13px; font-weight: 600">Ada Lovelace</span>
          <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">
            Orchestrator · online
          </span>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px">
        <dz-avatar-group>
          <dz-avatar ariaLabel="Grace Hopper">
            <dz-avatar-fallback>GH</dz-avatar-fallback>
          </dz-avatar>
          <dz-avatar ariaLabel="Linus Torvalds">
            <dz-avatar-fallback>LT</dz-avatar-fallback>
          </dz-avatar>
          <dz-avatar ariaLabel="Sam Altman">
            <dz-avatar-fallback>SA</dz-avatar-fallback>
          </dz-avatar>
        </dz-avatar-group>
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">
          4 agents in this run
        </span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
