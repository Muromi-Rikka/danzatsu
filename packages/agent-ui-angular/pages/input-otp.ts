import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@danzatsu/agent-ui-angular/input-otp";

@Component({
  selector: "dz-page",
  imports: [InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 420px; justify-items: start">
      <div>
        <div style="font-size: 15px; font-weight: 600">Verify the new device</div>
        <div style="font-size: 13px; opacity: 0.6">
          Enter the six digit code sent to ada@northwind.dev.
        </div>
      </div>
      <dz-input-otp [maxLength]="6" defaultValue="481" aria-label="Verification code">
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
      <div style="font-size: 12px; opacity: 0.6">The code expires in 10 minutes.</div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
