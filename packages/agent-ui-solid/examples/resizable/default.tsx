import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-solid/resizable";

const panel = {
  display: "grid",
  "place-items": "center",
  height: "100%",
  background: "#f4f4f5",
  color: "#18181b",
  "font-size": "13px",
};

export default function Example() {
  return (
    <div style={{ width: "100%", "max-width": "560px", height: "240px" }}>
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
