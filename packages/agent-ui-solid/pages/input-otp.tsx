import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@danzatsu/agent-ui-solid/input-otp";

export default function Page() {
  return (
    <div
      style={{
        display: "grid",
        gap: "14px",
        width: "100%",
        "max-width": "420px",
        "justify-items": "start",
      }}
    >
      <div>
        <div style={{ "font-size": "15px", "font-weight": 600 }}>Verify the new device</div>
        <div style={{ "font-size": "13px", opacity: 0.6 }}>
          Enter the six digit code sent to ada@northwind.dev.
        </div>
      </div>
      <InputOTP maxLength={6} defaultValue="481" aria-label="Verification code">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <div style={{ "font-size": "12px", opacity: 0.6 }}>The code expires in 10 minutes.</div>
    </div>
  );
}
