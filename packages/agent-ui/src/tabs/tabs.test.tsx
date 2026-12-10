import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

function Example({ variant = "default" as "default" | "line" }) {
  return (
    <Tabs defaultValue="one">
      <TabsList variant={variant}>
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
    const { container } = render(<Example variant="line" />);
    expect(container.querySelector(".ui-tabs")).not.toBeNull();
    const list = container.querySelector(".ui-tabs__list")!;
    expect(list.getAttribute("data-variant")).toBe("line");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("ui-tabs__trigger");
    expect(screen.getByRole("tabpanel")).toHaveClass("ui-tabs__content");
  });

  it("marks the selected tab and wires aria-controls", () => {
    render(<Example />);
    const tab = screen.getByRole("tab", { name: "One" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(tab.getAttribute("aria-controls")).toBeTruthy();
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tab.id);
    expect(screen.getByText("First panel")).toBeVisible();
    expect(screen.queryByText("Second panel")).toBeNull();
  });

  it("selects the next tab with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Example />);
    screen.getByRole("tab", { name: "One" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Second panel")).toBeVisible();
  });

  it("selects a tab on click and keeps the caller's class", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="one">
        <TabsList unstyled className="own-list">
          <TabsTrigger value="one" unstyled className="own-tab">
            One
          </TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>,
    );
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("tab", { name: "One" }).className).toBe("own-tab");
    await user.click(screen.getByRole("tab", { name: "Two" }));
    expect(screen.getByRole("tab", { name: "Two" }).getAttribute("aria-selected")).toBe("true");
  });
});
