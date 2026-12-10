import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Sidebar,
  SidebarCollapsible,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSide,
  SidebarTrigger,
  useSidebar,
} from "./sidebar";

@Component({
  selector: "dz-sidebar-state",
  template: `<output data-testid="state">{{ sidebar.state }}:{{ sidebar.open }}</output>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class StateView {
  readonly sidebar = useSidebar();
}

@Component({
  selector: "dz-sidebar-test",
  imports: [
    Sidebar,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarTrigger,
    StateView,
  ],
  template: `
    <dz-sidebar-provider
      [open]="openInput()"
      [side]="side()"
      [collapsible]="collapsible()"
      (onOpenChange)="changes.update((list) => [...list, $event])"
    >
      <dz-sidebar [unstyled]="unstyled()" [className]="rootClass()">
        <dz-sidebar-trigger>Toggle</dz-sidebar-trigger>
        <dz-sidebar-state />
        @if (withMenu()) {
          <dz-sidebar-menu>
            <dz-sidebar-menu-item>
              <dz-sidebar-menu-button [isActive]="true" variant="outline" size="sm" className="own">
                Files
              </dz-sidebar-menu-button>
            </dz-sidebar-menu-item>
          </dz-sidebar-menu>
        }
      </dz-sidebar>
    </dz-sidebar-provider>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly openInput = input<boolean>();
  readonly side = input<SidebarSide>("left");
  readonly collapsible = input<SidebarCollapsible>("offcanvas");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly withMenu = input(false);
  readonly changes = signal<boolean[]>([]);
}

function create(inputs: Record<string, unknown> = {}): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function aside(fixture: ComponentFixture<TestHost>): HTMLElement {
  return fixture.nativeElement.querySelector("aside")!;
}

function state(fixture: ComponentFixture<TestHost>): string {
  return fixture.nativeElement.querySelector('[data-testid="state"]')!.textContent;
}

describe("Sidebar", () => {
  it("toggles through the provider and exposes the state to useSidebar", async () => {
    const user = userEvent.setup();
    const fixture = create();
    expect(state(fixture)).toBe("expanded:true");
    expect(aside(fixture).getAttribute("data-state")).toBe("expanded");
    await user.click(
      fixture.nativeElement.querySelector('button[aria-label="Toggle sidebar"]') as HTMLElement,
    );
    fixture.detectChanges();
    expect(state(fixture)).toBe("collapsed:false");
    expect(aside(fixture).getAttribute("data-state")).toBe("collapsed");
  });

  it("keeps a controlled sidebar closed and reports onOpenChange", async () => {
    const user = userEvent.setup();
    const fixture = create({ openInput: false });
    expect(state(fixture)).toBe("collapsed:false");
    await user.click(
      fixture.nativeElement.querySelector('button[aria-label="Toggle sidebar"]') as HTMLElement,
    );
    fixture.detectChanges();
    expect(fixture.componentInstance.changes()).toEqual([true]);
    expect(state(fixture)).toBe("collapsed:false");
  });

  it("renders side and collapsible as data attributes", () => {
    const fixture = create({ side: "right", collapsible: "icon" });
    const sidebar = aside(fixture);
    expect(sidebar.getAttribute("data-side")).toBe("right");
    expect(sidebar.getAttribute("data-collapsible")).toBe("icon");
    expect(sidebar.className).toBe("ui-sidebar");
  });

  it("renders menu buttons with active, variant and size attributes", () => {
    const fixture = create({ withMenu: true });
    const button = fixture.nativeElement.querySelector(
      'button[data-variant="outline"]',
    ) as HTMLElement;
    expect([...button.classList].sort()).toEqual(["own", "ui-sidebar__menu-button"]);
    expect(button.getAttribute("data-active")).toBe("true");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
    expect(button.querySelector(".ui-sidebar__menu-indicator")).toBeNull();
  });

  it("drops every ui- class from an unstyled sidebar", () => {
    const fixture = create({ unstyled: true, rootClass: "own" });
    expect(aside(fixture).className).toBe("own");
  });

  it("throws when useSidebar is read outside the provider", () => {
    expect(() => TestBed.createComponent(StateView)).toThrow("SidebarProvider");
  });
});
