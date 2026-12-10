import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@danzatsu/agent-ui-angular/hover-card";

@Component({
  selector: "dz-page",
  imports: [HoverCard, HoverCardTrigger, HoverCardContent],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="font-size: 15px; font-weight: 600">Reviewers</div>
        <div style="display: grid; gap: 12px">
          <div style="display: flex; align-items: center; gap: 10px">
            <span
              style="width: 28px; height: 28px; border-radius: 999px; background: rgba(0, 0, 0, 0.08); display: grid; place-items: center; font-size: 12px"
              >MC</span
            >
            <dz-hover-card>
              <dz-hover-card-trigger>@mira</dz-hover-card-trigger>
              <dz-hover-card-content>
                <strong>Mira Chen</strong>
                <p style="margin: 4px 0 0; opacity: 0.7">
                  Reviews agent runs for the platform team and owns the approval rules.
                </p>
              </dz-hover-card-content>
            </dz-hover-card>
          </div>
          <div style="display: flex; align-items: center; gap: 10px">
            <span
              style="width: 28px; height: 28px; border-radius: 999px; background: rgba(0, 0, 0, 0.08); display: grid; place-items: center; font-size: 12px"
              >SI</span
            >
            <span style="font-size: 14px">@sam · checkout agent</span>
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
