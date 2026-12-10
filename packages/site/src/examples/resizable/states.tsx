import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@danzatsu/agent-ui/resizable";

const panel = {
  display: "grid",
  placeItems: "center",
  height: "100%",
  padding: 12,
  background: "#fafafa",
  color: "#18181b",
  fontSize: 13,
};

export default function Example() {
  return (
    <div style={{ width: "100%", maxWidth: 560, height: 260 }}>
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
