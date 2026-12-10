import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@danzatsu/agent-ui/tooltip";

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
        <div style={{ fontSize: 15, fontWeight: 600 }}>Run toolbar</div>
        <TooltipProvider delayDuration={150}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Tooltip>
              <TooltipTrigger>Rerun</TooltipTrigger>
              <TooltipContent>Queue the same prompt again</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger>Copy ID</TooltipTrigger>
              <TooltipContent>Copy the run ID to the clipboard</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger>Export</TooltipTrigger>
              <TooltipContent>Download the full trace as JSON</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
        <div style={{ fontSize: 13, opacity: 0.6 }}>
          Hover a control to see what it does without leaving the run.
        </div>
      </div>
    </div>
  );
}
