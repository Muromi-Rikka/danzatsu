import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "./sidebar";

const State = defineComponent({
  name: "State",
  setup() {
    const context = useSidebar();
    return () =>
      h("output", { "data-testid": "state" }, `${context.state}:${String(context.open)}`);
  },
});

function providerWith(slots: () => unknown, props: Record<string, unknown> = {}) {
  return h(SidebarProvider, props, { default: slots });
}

describe("Sidebar", () => {
  it("toggles through the provider and exposes the state to useSidebar", async () => {
    const user = userEvent.setup();
    render(
      h(SidebarProvider, null, {
        default: () =>
          h(
            Sidebar,
            { "data-testid": "sidebar" },
            {
              default: () => [h(SidebarTrigger, null, { default: () => "Toggle" }), h(State)],
            },
          ),
      }),
    );
    expect(screen.getByTestId("state").textContent).toBe("expanded:true");
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("expanded");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await nextTick();
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
    expect(screen.getByTestId("sidebar").getAttribute("data-state")).toBe("collapsed");
  });

  it("keeps a controlled sidebar closed and reports onOpenChange", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      h(
        SidebarProvider,
        { open: false, onOpenChange },
        {
          default: () =>
            h(
              Sidebar,
              { "data-testid": "sidebar" },
              {
                default: () => [h(SidebarTrigger, null, { default: () => "Toggle" }), h(State)],
              },
            ),
        },
      ),
    );
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    await nextTick();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("state").textContent).toBe("collapsed:false");
  });

  it("renders side and collapsible as data attributes", () => {
    render(
      h(
        SidebarProvider,
        { side: "right", collapsible: "icon" },
        {
          default: () => h(Sidebar, { "data-testid": "sidebar" }),
        },
      ),
    );
    const sidebar = screen.getByTestId("sidebar");
    expect(sidebar.getAttribute("data-side")).toBe("right");
    expect(sidebar.getAttribute("data-collapsible")).toBe("icon");
    expect(sidebar.className).toBe("ui-sidebar");
  });

  it("renders menu buttons with active, variant and size attributes", () => {
    render(
      h(SidebarProvider, null, {
        default: () =>
          h(Sidebar, null, {
            default: () =>
              h(SidebarMenu, null, {
                default: () =>
                  h(SidebarMenuItem, null, {
                    default: () =>
                      h(
                        SidebarMenuButton,
                        {
                          isActive: true,
                          variant: "outline",
                          size: "sm",
                          className: "own",
                        },
                        { default: () => "Files" },
                      ),
                  }),
              }),
          }),
      }),
    );
    const button = screen.getByRole("button", { name: "Files" });
    expect(button.className).toBe("ui-sidebar__menu-button own");
    expect(button.getAttribute("data-active")).toBe("true");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class from an unstyled sidebar", () => {
    render(
      h(SidebarProvider, null, {
        default: () => h(Sidebar, { unstyled: true, className: "own", "data-testid": "sidebar" }),
      }),
    );
    expect(screen.getByTestId("sidebar").className).toBe("own");
  });

  it("throws when useSidebar is read outside the provider", () => {
    expect(() => render(Sidebar)).toThrow("SidebarProvider");
  });
});
