import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

@Component({
  selector: "dz-tabs-test",
  imports: [Tabs, TabsList, TabsTrigger, TabsContent],
  template: `
    <dz-tabs defaultValue="one">
      <dz-tabs-list [variant]="variant()" [unstyled]="unstyled()" className="own-list">
        <dz-tabs-trigger value="one" [unstyled]="unstyled()" className="own-tab"
          >One</dz-tabs-trigger
        >
        <dz-tabs-trigger value="two">Two</dz-tabs-trigger>
      </dz-tabs-list>
      <dz-tabs-content value="one">First panel</dz-tabs-content>
      <dz-tabs-content value="two">Second panel</dz-tabs-content>
    </dz-tabs>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly variant = input<"default" | "line">("default");
  readonly unstyled = input(false);
}

describe("Tabs", () => {
  it("renders list, trigger and content classes and the variant", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-tabs")).not.toBeNull();
    const list = fixture.nativeElement.querySelector(".ui-tabs__list");
    expect(list.getAttribute("data-variant")).toBe("default");
    expect(fixture.nativeElement.querySelector(".ui-tabs__trigger").className).toContain(
      "ui-tabs__trigger",
    );
    expect(fixture.nativeElement.querySelector(".ui-tabs__content")).not.toBeNull();
  });

  it("marks the selected tab and wires aria-controls", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const tab = fixture.nativeElement.querySelectorAll(".ui-tabs__trigger")[0];
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(tab.getAttribute("aria-controls")).toBeTruthy();
    const panel = fixture.nativeElement.querySelector(".ui-tabs__content");
    expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
    expect(panel.textContent).toContain("First panel");
    expect(fixture.nativeElement.textContent).not.toContain("Second panel");
  });

  it("selects the next tab with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const tabs = fixture.nativeElement.querySelectorAll(".ui-tabs__trigger");
    tabs[0].focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(fixture.nativeElement.textContent).toContain("Second panel");
  });

  it("selects a tab on click and keeps the caller's class", async () => {
    const user = userEvent.setup();
    const unstyled = TestBed.createComponent(TestHost);
    unstyled.componentRef.setInput("unstyled", true);
    unstyled.detectChanges();
    expect((unstyled.nativeElement as HTMLElement).querySelector(".own-list")?.className).toBe(
      "own-list",
    );
    const ownTab = (unstyled.nativeElement as HTMLElement).querySelector<HTMLElement>(".own-tab");
    expect(ownTab?.className).toBe("own-tab");

    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const tabs = fixture.nativeElement.querySelectorAll(".ui-tabs__trigger");
    await user.click(tabs[1]);
    fixture.detectChanges();
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
  });
});
