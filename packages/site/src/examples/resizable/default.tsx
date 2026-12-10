import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@danzatsu/agent-ui/resizable";

const panel = {
  display: "grid",
  placeItems: "center",
  height: "100%",
  background: "#f4f4f5",
  color: "#18181b",
  fontSize: 13,
};

export default function Example() {
  return (
    <div style={{ width: "100%", maxWidth: 560, height: 240 }}>
      <ResizablePanelGroup>
        <ResizablePanel defaultSize={30}>
          <div style={panel}>Files</div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={70}>
          <div style={panel}>Preview</div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
