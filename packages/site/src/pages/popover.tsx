import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui/popover";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 460 }}>
      <div
        style={{
          border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
          borderRadius: 12,
          padding: 20,
          display: "grid",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Run 142</div>
            <div style={{ fontSize: 13, opacity: 0.6 }}>checkout agent · 4m 12s</div>
          </div>
          <Popover>
            <PopoverTrigger>Show details</PopoverTrigger>
            <PopoverContent>
              <PopoverHeader>
                <PopoverTitle>Run 142</PopoverTitle>
                <PopoverDescription>
                  Started by Mira from the checkout agent, 4 minutes ago.
                </PopoverDescription>
              </PopoverHeader>
              <div style={{ display: "grid", gap: 6, fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Tokens</span>
                  <span style={{ opacity: 0.6 }}>18,204</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Cost</span>
                  <span style={{ opacity: 0.6 }}>$0.42</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Retries</span>
                  <span style={{ opacity: 0.6 }}>1</span>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <div style={{ fontSize: 14, opacity: 0.7 }}>
          Waiting on a review decision before the final handoff.
        </div>
      </div>
    </div>
  );
}
