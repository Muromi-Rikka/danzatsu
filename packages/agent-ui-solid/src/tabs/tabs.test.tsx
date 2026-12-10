import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

function Example(props: { variant?: "default" | "line" }) {
  return (
    <Tabs defaultValue="one">
      <TabsList variant={props.variant ?? "default"}>
        <TabsTrigger value="one">One</TabsTrigger>
        <TabsTrigger value="two">Two</TabsTrigger>
      </TabsList>
      <TabsContent value="one">First panel</TabsContent>
      <TabsContent value="two">Second panel</TabsContent>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("renders list, trigger and content classes and the variant", () => {
    const { container } = render(() => <Example variant="line" />);
    flush();
    expect(container.querySelector(".ui-tabs")).not.toBeNull();
    const list = container.querySelector(".ui-tabs__list")!;
    expect(list.getAttribute("data-variant")).toBe("line");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("ui-tabs__trigger");
    expect(screen.getByRole("tabpanel")).toHaveClass("ui-tabs__content");
  });

  it("marks the selected tab and wires aria-controls", () => {
    render(() => <Example />);
    flush();
    const tab = screen.getByRole("tab", { name: "One" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(tab.getAttribute("aria-controls")).toBeTruthy();
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tab.id);
    expect(screen.getByText("First panel")).toBeVisible();
    expect(screen.queryByText("Second panel")).toBeNull();
  });

  it("selects the next tab with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <Example />);
    flush();
    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}");
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, 0);
    await promise;
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Second panel")).toBeVisible();
  });

  it("selects a tab on click and keeps the caller's class", async () => {
    const user = userEvent.setup();
    render(() => (
      <Tabs defaultValue="one">
        <TabsList unstyled class="own-list">
          <TabsTrigger value="one" unstyled class="own-tab">
            One
          </TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>
    ));
    flush();
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("own-tab");
    await user.click(screen.getByRole("tab", { name: "Two" }));
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
  });

  it("updates the selection when the controlled value changes", () => {
    const [value, setValue] = createSignal("one");
    render(() => (
      <Tabs value={value()} onValueChange={(next) => setValue(next ?? "one")}>
        <TabsList>
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>
    ));
    flush();
    expect(screen.getByRole("tab", { name: "One" }).getAttribute("aria-selected")).toBe("true");
    setValue("two");
    flush();
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
  });
});
