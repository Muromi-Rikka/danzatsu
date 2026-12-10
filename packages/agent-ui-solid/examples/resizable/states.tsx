import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-solid/resizable";

const panel = {
  display: "grid",
  "place-items": "center",
  height: "100%",
  padding: "12px",
  background: "#fafafa",
  color: "#18181b",
  "font-size": "13px",
};

export default function Example() {
  return (
    <div style={{ width: "100%", "max-width": "560px", height: "260px" }}>
      <ResizablePanelGroup direction="vertical">
        <ResizablePanel defaultSize={35} minSize={15}>
          <div style={panel}>Tool output</div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={65} collapsible collapsedSize={6}>
          <div style={panel}>Terminal (collapsible)</div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
