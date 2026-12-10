import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createResizableController } from "@ui-sdk/react/resizable";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./resizable";

describe("Resizable", () => {
  it("renders the group, panels and a separator handle with base classes", () => {
    const { container } = render(
      <ResizablePanelGroup>
        <ResizablePanel>Files</ResizablePanel>
        <ResizableHandle aria-label="Resize files" />
        <ResizablePanel>Editor</ResizablePanel>
      </ResizablePanelGroup>,
    );
    const group = container.querySelector(".ui-resizable");
    expect(group?.getAttribute("data-orientation")).toBe("horizontal");
    expect(container.querySelectorAll(".ui-resizable__panel")).toHaveLength(2);
    const handle = container.querySelector(".ui-resizable__handle");
    expect(handle?.getAttribute("aria-label")).toBe("Resize files");
    expect(handle?.getAttribute("aria-orientation")).toBe("vertical");
    expect(screen.getByText("Files")).toBeTruthy();
  });

  it("stacks panels when direction is vertical", () => {
    const { container } = render(
      <ResizablePanelGroup direction="vertical">
        <ResizablePanel>Inbox</ResizablePanel>
        <ResizableHandle aria-label="Resize inbox" />
        <ResizablePanel>Report</ResizablePanel>
      </ResizablePanelGroup>,
    );
    const group = container.querySelector(".ui-resizable");
    expect(group?.getAttribute("data-orientation")).toBe("vertical");
    const handle = container.querySelector(".ui-resizable__handle");
    expect(handle?.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("forwards layout changes from the ui-sdk controller", async () => {
    const controller = createResizableController();
    const onLayoutChange = vi.fn();
    render(
      <ResizablePanelGroup controller={controller} onLayoutChange={onLayoutChange}>
        <ResizablePanel defaultSize={50}>Left</ResizablePanel>
        <ResizableHandle aria-label="Resize" />
        <ResizablePanel defaultSize={50}>Right</ResizablePanel>
      </ResizablePanelGroup>,
    );
    await waitFor(() => expect(controller.getLayout()).toHaveLength(2));
    controller.setLayout([30, 70]);
    expect(onLayoutChange).toHaveBeenCalled();
  });

  it("renders the grip when withHandle is set", () => {
    const { container } = render(
      <ResizablePanelGroup>
        <ResizablePanel>Left</ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel>Right</ResizablePanel>
      </ResizablePanelGroup>,
    );
    const grip = container.querySelector(".ui-resizable__grip");
    expect(grip?.getAttribute("aria-hidden")).toBe("true");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(
      <ResizablePanelGroup unstyled className="own">
        <ResizablePanel unstyled className="panel">
          Left
        </ResizablePanel>
        <ResizableHandle unstyled className="handle" />
      </ResizablePanelGroup>,
    );
    const group = container.querySelector<HTMLElement>(":scope > *")!;
    expect(group.className).toBe("own");
    expect(container.querySelector(".ui-resizable")).toBeNull();
    expect(container.querySelector(".ui-resizable__panel")).toBeNull();
    expect(container.querySelector(".ui-resizable__handle")).toBeNull();
  });

  it("updates when direction changes after render", () => {
    const { container, rerender } = render(
      <ResizablePanelGroup direction="horizontal">
        <ResizablePanel>Top</ResizablePanel>
        <ResizableHandle aria-label="Resize" />
        <ResizablePanel>Bottom</ResizablePanel>
      </ResizablePanelGroup>,
    );
    const group = () => container.querySelector(".ui-resizable");
    expect(group()?.getAttribute("data-orientation")).toBe("horizontal");
    rerender(
      <ResizablePanelGroup direction="vertical">
        <ResizablePanel>Top</ResizablePanel>
        <ResizableHandle aria-label="Resize" />
        <ResizablePanel>Bottom</ResizablePanel>
      </ResizablePanelGroup>,
    );
    expect(group()?.getAttribute("data-orientation")).toBe("vertical");
  });
});
