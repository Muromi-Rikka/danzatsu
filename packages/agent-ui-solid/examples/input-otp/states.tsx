import { InputOTP, InputOTPGroup, InputOTPSlot } from "@danzatsu/agent-ui-solid/input-otp";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <InputOTP maxLength={4} defaultValue="9351" aria-label="Filled code">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
        </InputOTPGroup>
      </InputOTP>
      <InputOTP maxLength={4} defaultValue="12" aria-label="Disabled code" disabled>
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}
