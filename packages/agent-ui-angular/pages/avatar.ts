import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
} from "@danzatsu/agent-ui-angular/avatar";

@Component({
  selector: "dz-page",
  imports: [Avatar, AvatarFallback, AvatarBadge, AvatarGroup],
  template: `
    <div style="display: grid; gap: 24px; width: 100%; max-width: 420px">
      <div style="display: flex; align-items: center; gap: 16px">
        <dz-avatar size="lg" ariaLabel="Ada Lovelace">
          <dz-avatar-fallback>AL</dz-avatar-fallback>
          <dz-avatar-badge />
        </dz-avatar>
        <div style="display: grid; gap: 2px">
          <span style="font-size: 15px; font-weight: 600">Ada Lovelace</span>
          <span style="font-size: 13px; color: rgba(0, 0, 0, 0.45)">Running billing sync</span>
        </div>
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
        <dz-avatar ariaLabel="Sam Altman">
          <dz-avatar-fallback>SA</dz-avatar-fallback>
        </dz-avatar>
      </dz-avatar-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
