import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "./navigation-menu";

@Component({
  selector: "dz-navigation-menu-test",
  imports: [
    NavigationMenu,
    NavigationMenuList,
    NavigationMenuItem,
    NavigationMenuTrigger,
    NavigationMenuContent,
    NavigationMenuLink,
    NavigationMenuViewport,
  ],
  template: `
    <dz-navigation-menu ariaLabel="Main" [unstyled]="unstyled()" [className]="rootClass()">
      <dz-navigation-menu-list [unstyled]="unstyled()" [className]="listClass()">
        <dz-navigation-menu-item value="guides" [unstyled]="unstyled()" [className]="itemClass()">
          <dz-navigation-menu-trigger [unstyled]="unstyled()" [className]="triggerClass()">
            {{ label() }}
          </dz-navigation-menu-trigger>
          <dz-navigation-menu-content [unstyled]="unstyled()">
            <dz-navigation-menu-link href="/docs">Introduction</dz-navigation-menu-link>
          </dz-navigation-menu-content>
        </dz-navigation-menu-item>
      </dz-navigation-menu-list>
      <dz-navigation-menu-viewport />
    </dz-navigation-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly label = input("Guides");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly listClass = input("");
  readonly itemClass = input("");
  readonly triggerClass = input("");
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

async function settle(fixture: ReturnType<typeof create>) {
  await fixture.whenStable();
  fixture.detectChanges();
}

@Component({
  selector: "dz-navigation-menu-controlled-test",
  imports: [
    NavigationMenu,
    NavigationMenuList,
    NavigationMenuItem,
    NavigationMenuTrigger,
    NavigationMenuContent,
    NavigationMenuLink,
  ],
  template: `
    <dz-navigation-menu ariaLabel="Main" [value]="value()">
      <dz-navigation-menu-list>
        <dz-navigation-menu-item value="guides">
          <dz-navigation-menu-trigger>Guides</dz-navigation-menu-trigger>
          <dz-navigation-menu-content>
            <dz-navigation-menu-link href="/docs">Introduction</dz-navigation-menu-link>
          </dz-navigation-menu-content>
        </dz-navigation-menu-item>
      </dz-navigation-menu-list>
    </dz-navigation-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ControlledHost {
  readonly value = input<string | null>("guides");
}

describe("NavigationMenu", () => {
  it("renders the nav, list, item and trigger classes", () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    const nav = element.querySelector("[role='navigation']")!;
    expect(nav.className).toBe("ui-navigation-menu");
    expect(nav.getAttribute("aria-label")).toBe("Main");
    expect(element.querySelector(".ui-navigation-menu__list")).not.toBeNull();
    expect(element.querySelector(".ui-navigation-menu__item")).not.toBeNull();
    const trigger = element.querySelector("button")!;
    expect(trigger.className).toBe("ui-navigation-menu__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the panel from the trigger", async () => {
    const fixture = create();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector("button")!;
    await userEvent.click(trigger);
    await settle(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector("button")!.getAttribute("aria-expanded")).toBe("true");
    expect(element.querySelector("a.ui-navigation-menu__link")?.textContent).toBe("Introduction");
  });

  it("drops ui- classes when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("label", "Home");
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own-nav");
    fixture.componentRef.setInput("listClass", "own-list");
    fixture.componentRef.setInput("itemClass", "own-item");
    fixture.componentRef.setInput("triggerClass", "own-trigger");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector("[role='navigation']")!.className).toBe("own-nav");
    expect(element.querySelector(".own-list")?.className).toBe("own-list");
    expect(element.querySelector(".own-item")?.className).toBe("own-item");
    expect(element.querySelector("button")!.className).toBe("own-trigger");
  });

  it("closes the open panel when the controlled value becomes null", async () => {
    const fixture = TestBed.createComponent(ControlledHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector("button")!;
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fixture.componentRef.setInput("value", null);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });
});
