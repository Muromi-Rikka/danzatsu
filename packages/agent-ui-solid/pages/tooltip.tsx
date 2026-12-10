import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@danzatsu/agent-ui-solid/tooltip";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "460px" }}>
      <div
        style={{
          border: "1px solid rgba(0, 0, 0, 0.12)",
          "border-radius": "12px",
          padding: "20px",
          display: "grid",
          gap: "14px",
        }}
      >
        <div style={{ "font-size": "15px", "font-weight": 600 }}>Run toolbar</div>
        <TooltipProvider delayDuration={150}>
          <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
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
        <div style={{ "font-size": "13px", opacity: 0.6 }}>
          Hover a control to see what it does without leaving the run.
        </div>
      </div>
    </div>
  );
}
