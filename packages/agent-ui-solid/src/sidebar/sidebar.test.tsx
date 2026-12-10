import { describe, expect, it, vi } from "vitest";
import { createRoot, createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "./sidebar";

function State() {
  const { state, open } = useSidebar();
  return (
    <output data-testid="state">
      {state()}:{String(open())}
    </output>
  );
}

describe("Sidebar", () => {
  it("toggles through the provider and exposes the state to useSidebar", async () => {
    const user = userEvent.setup();
    render(() => (
      <SidebarProvider>
        <Sidebar data-testid="sidebar">
          <SidebarTrigger>Toggle</SidebarTrigger>
          <State />
        </Sidebar>
      </SidebarProvider>
    ));
    flush();
    expect(screen.getByTestId("state").textContent).toBe("expanded:true");
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("expanded");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("collapsed");
  });

  it("keeps a controlled sidebar closed and reports onOpenChange", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(() => (
      <SidebarProvider open={false} onOpenChange={onOpenChange}>
        <Sidebar data-testid="sidebar">
          <SidebarTrigger>Toggle</SidebarTrigger>
          <State />
        </Sidebar>
      </SidebarProvider>
    ));
    flush();
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
  });

  it("renders side and collapsible as data attributes", () => {
    render(() => (
      <SidebarProvider side="right" collapsible="icon">
        <Sidebar data-testid="sidebar" />
      </SidebarProvider>
    ));
    flush();
    const sidebar = screen.getByTestId("sidebar");
    expect(sidebar.getAttribute("data-side")).toBe("right");
    expect(sidebar.getAttribute("data-collapsible")).toBe("icon");
    expect(sidebar.className).toBe("ui-sidebar");
  });

  it("renders menu buttons with active, variant and size attributes", () => {
    render(() => (
      <SidebarProvider>
        <Sidebar>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton isActive variant="outline" size="sm" class="own">
                Files
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
      </SidebarProvider>
    ));
    flush();
    const button = screen.getByRole("button", { name: "Files" });
    expect(button.className).toBe("ui-sidebar__menu-button own");
    expect(button.getAttribute("data-active")).toBe("true");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class from an unstyled sidebar", () => {
    render(() => (
      <SidebarProvider>
        <Sidebar unstyled class="own" data-testid="sidebar" />
      </SidebarProvider>
    ));
    flush();
    expect(screen.getByTestId("sidebar").className).toBe("own");
  });

  it("reacts when the open prop changes after render", () => {
    const [open, setOpen] = createSignal(true);
    render(() => (
      <SidebarProvider open={open()}>
        <Sidebar data-testid="sidebar" />
      </SidebarProvider>
    ));
    flush();
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("expanded");
    setOpen(false);
    flush();
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("collapsed");
  });

  it("toggles from the rail", async () => {
    const user = userEvent.setup();
    render(() => (
      <SidebarProvider>
        <Sidebar data-testid="sidebar">
          <SidebarRail />
          <State />
        </Sidebar>
      </SidebarProvider>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
  });

  it("throws when useSidebar is read outside the provider", () => {
    expect(() => createRoot(() => useSidebar())).toThrow("SidebarProvider");
  });
});
