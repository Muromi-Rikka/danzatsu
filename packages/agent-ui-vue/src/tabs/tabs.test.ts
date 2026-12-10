import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const Example = defineComponent({
  name: "Example",
  props: { variant: { type: String, default: "default" } },
  setup(props) {
    return () =>
      h(
        Tabs,
        { defaultValue: "one" },
        {
          default: () => [
            h(
              TabsList,
              { variant: props.variant as "default" | "line" },
              {
                default: () => [
                  h(TabsTrigger, { value: "one" }, { default: () => "One" }),
                  h(TabsTrigger, { value: "two" }, { default: () => "Two" }),
                ],
              },
            ),
            h(TabsContent, { value: "one" }, { default: () => "First panel" }),
            h(TabsContent, { value: "two" }, { default: () => "Second panel" }),
          ],
        },
      );
  },
});

describe("Tabs", () => {
  it("renders list, trigger and content classes and the variant", () => {
    const mounted = render(Example, { props: { variant: "line" } });
    const container = mounted.container;
    expect(container.querySelector(".ui-tabs")).not.toBeNull();
    const list = container.querySelector(".ui-tabs__list");
    expect(list?.getAttribute("data-variant")).toBe("line");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("ui-tabs__trigger");
    expect(screen.getByRole("tabpanel")).toHaveClass("ui-tabs__content");
  });

  it("marks the selected tab and wires aria-controls", () => {
    render(Example);
    const tab = screen.getByRole("tab", { name: "One" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(tab.getAttribute("aria-controls")).toBeTruthy();
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tab.id);
    expect(screen.getByText("First panel")).toBeVisible();
    expect(screen.queryByText("Second panel")).toBeNull();
  });

  it("selects the next tab with the arrow keys", async () => {
    const user = userEvent.setup();
    render(Example);
    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}");
    await nextTick();
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Second panel")).toBeVisible();
  });

  it("selects a tab on click and keeps the caller's class", async () => {
    const user = userEvent.setup();
    render(
      h(
        Tabs,
        { defaultValue: "one" },
        {
          default: () => [
            h(
              TabsList,
              { unstyled: true, className: "own-list" },
              {
                default: () => [
                  h(
                    TabsTrigger,
                    { value: "one", unstyled: true, className: "own-tab" },
                    {
                      default: () => "One",
                    },
                  ),
                  h(TabsTrigger, { value: "two" }, { default: () => "Two" }),
                ],
              },
            ),
            h(TabsContent, { value: "one" }, { default: () => "First panel" }),
            h(TabsContent, { value: "two" }, { default: () => "Second panel" }),
          ],
        },
      ),
    );
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("own-tab");
    await user.click(screen.getByRole("tab", { name: "Two" }));
    await nextTick();
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
  });
});
