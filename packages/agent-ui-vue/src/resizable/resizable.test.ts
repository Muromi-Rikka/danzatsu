import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import { h } from "vue";
import { createResizableController } from "@ui-sdk/vue/resizable";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./resizable";

describe("Resizable", () => {
  it("renders the group, panels and a separator handle with base classes", () => {
    const mounted = render(ResizablePanelGroup, {
      slots: {
        default: () => [
          h(ResizablePanel, null, () => "Files"),
          h(ResizableHandle, { "aria-label": "Resize files" }),
          h(ResizablePanel, null, () => "Editor"),
        ],
      },
    });
    const container = mounted.container;
    const group = container.querySelector(".ui-resizable");
    expect(group?.getAttribute("data-orientation")).toBe("horizontal");
    expect(container.querySelectorAll(".ui-resizable__panel")).toHaveLength(2);
    const handle = container.querySelector(".ui-resizable__handle");
    expect(handle?.getAttribute("aria-label")).toBe("Resize files");
    expect(handle?.getAttribute("aria-orientation")).toBe("vertical");
    expect(screen.getByText("Files")).toBeTruthy();
  });

  it("stacks panels when direction is vertical", () => {
    const mounted = render(ResizablePanelGroup, {
      props: { direction: "vertical" },
      slots: {
        default: () => [
          h(ResizablePanel, null, () => "Inbox"),
          h(ResizableHandle, { "aria-label": "Resize inbox" }),
          h(ResizablePanel, null, () => "Report"),
        ],
      },
    });
    const container = mounted.container;
    const group = container.querySelector(".ui-resizable");
    expect(group?.getAttribute("data-orientation")).toBe("vertical");
    const handle = container.querySelector(".ui-resizable__handle");
    expect(handle?.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("forwards layout changes from the ui-sdk controller", async () => {
    const controller = createResizableController();
    const onLayoutChange = vi.fn();
    render(ResizablePanelGroup, {
      props: { controller, onLayoutChange },
      slots: {
        default: () => [
          h(ResizablePanel, { defaultSize: 50 }, () => "Left"),
          h(ResizableHandle, { "aria-label": "Resize" }),
          h(ResizablePanel, { defaultSize: 50 }, () => "Right"),
        ],
      },
    });
    await waitFor(() => expect(controller.getLayout()).toHaveLength(2));
    controller.setLayout([30, 70]);
    expect(onLayoutChange).toHaveBeenCalled();
  });

  it("renders the grip when withHandle is set", () => {
    const mounted = render(ResizablePanelGroup, {
      slots: {
        default: () => [
          h(ResizablePanel, null, () => "Left"),
          h(ResizableHandle, { withHandle: true }),
          h(ResizablePanel, null, () => "Right"),
        ],
      },
    });
    const container = mounted.container;
    const grip = container.querySelector(".ui-resizable__grip");
    expect(grip?.getAttribute("aria-hidden")).toBe("true");
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(ResizablePanelGroup, {
      props: { unstyled: true, className: "own" },
      slots: {
        default: () => [
          h(ResizablePanel, { unstyled: true, className: "panel" }, () => "Left"),
          h(ResizableHandle, { unstyled: true, className: "handle" }),
        ],
      },
    });
    const container = mounted.container;
    const group = container.querySelector<HTMLElement>(":scope > *")!;
    expect(group.className).toBe("own");
    expect(container.querySelector(".ui-resizable")).toBeNull();
    expect(container.querySelector(".ui-resizable__panel")).toBeNull();
    expect(container.querySelector(".ui-resizable__handle")).toBeNull();
  });

  it("updates when direction changes after render", async () => {
    const view = render(ResizablePanelGroup, {
      props: { direction: "horizontal" },
      slots: {
        default: () => [
          h(ResizablePanel, null, () => "Top"),
          h(ResizableHandle, { "aria-label": "Resize" }),
          h(ResizablePanel, null, () => "Bottom"),
        ],
      },
    });
    const group = () => view.container.querySelector(".ui-resizable");
    expect(group()?.getAttribute("data-orientation")).toBe("horizontal");
    await view.rerender({ direction: "vertical" });
    expect(group()?.getAttribute("data-orientation")).toBe("vertical");
  });
});
