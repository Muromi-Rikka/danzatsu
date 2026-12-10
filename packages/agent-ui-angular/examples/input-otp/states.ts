import { ChangeDetectionStrategy, Component } from "@angular/core";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@danzatsu/agent-ui-angular/input-otp";

@Component({
  selector: "dz-example",
  imports: [InputOTP, InputOTPGroup, InputOTPSlot],
  template: `
    <div style="display: grid; gap: 16px">
      <dz-input-otp [maxLength]="4" defaultValue="9351" aria-label="Filled code">
        <dz-input-otp-group>
          <dz-input-otp-slot [index]="0" />
          <dz-input-otp-slot [index]="1" />
          <dz-input-otp-slot [index]="2" />
          <dz-input-otp-slot [index]="3" />
        </dz-input-otp-group>
      </dz-input-otp>
      <dz-input-otp [maxLength]="4" defaultValue="12" aria-label="Disabled code" [disabled]="true">
        <dz-input-otp-group>
          <dz-input-otp-slot [index]="0" />
          <dz-input-otp-slot [index]="1" />
          <dz-input-otp-slot [index]="2" />
          <dz-input-otp-slot [index]="3" />
        </dz-input-otp-group>
      </dz-input-otp>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
