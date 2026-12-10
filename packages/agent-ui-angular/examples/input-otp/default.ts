import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@danzatsu/agent-ui-angular/input-otp";

@Component({
  selector: "dz-example",
  imports: [InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator],
  template: `
    <dz-input-otp [maxLength]="6" aria-label="Verification code">
      <dz-input-otp-group>
        <dz-input-otp-slot [index]="0" />
        <dz-input-otp-slot [index]="1" />
        <dz-input-otp-slot [index]="2" />
      </dz-input-otp-group>
      <dz-input-otp-separator />
      <dz-input-otp-group>
        <dz-input-otp-slot [index]="3" />
        <dz-input-otp-slot [index]="4" />
        <dz-input-otp-slot [index]="5" />
      </dz-input-otp-group>
    </dz-input-otp>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
