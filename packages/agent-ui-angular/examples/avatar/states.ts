import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
} from "@danzatsu/agent-ui-angular/avatar";

@Component({
  selector: "dz-example",
  imports: [Avatar, AvatarFallback, AvatarBadge, AvatarGroup],
  template: `
    <div style="display: grid; gap: 20px">
      <div style="display: flex; align-items: center; gap: 12px">
        <dz-avatar size="sm" ariaLabel="Sam">
          <dz-avatar-fallback>SM</dz-avatar-fallback>
        </dz-avatar>
        <dz-avatar ariaLabel="Ada Lovelace">
          <dz-avatar-fallback>AL</dz-avatar-fallback>
        </dz-avatar>
        <dz-avatar size="lg" ariaLabel="Grace Hopper">
          <dz-avatar-fallback>GH</dz-avatar-fallback>
          <dz-avatar-badge />
        </dz-avatar>
      </div>
      <dz-avatar-group>
        <dz-avatar ariaLabel="Ada Lovelace">
          <dz-avatar-fallback>AL</dz-avatar-fallback>
        </dz-avatar>
        <dz-avatar ariaLabel="Grace Hopper">
          <dz-avatar-fallback>GH</dz-avatar-fallback>
        </dz-avatar>
        <dz-avatar ariaLabel="Linus Torvalds">
          <dz-avatar-fallback>LT</dz-avatar-fallback>
        </dz-avatar>
      </dz-avatar-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
