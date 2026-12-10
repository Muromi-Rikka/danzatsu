import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";
import { HoverCardTrigger as UiHoverCardTrigger } from "@ui-sdk/angular/hover-card";

@Component({
  selector: "dz-hover-card-test",
  imports: [HoverCard, HoverCardTrigger, HoverCardContent],
  template: `
    <dz-hover-card [delay]="0" [closeDelay]="0">
      <dz-hover-card-trigger [href]="href()">Team</dz-hover-card-trigger>
      <dz-hover-card-content [unstyled]="unstyled()" [className]="className()">
        <p>Join the team page</p>
      </dz-hover-card-content>
    </dz-hover-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly href = input("/team");
  readonly unstyled = input(false);
  readonly className = input("own");
}

@Component({
  selector: "dz-hover-card-as-child-test",
  imports: [HoverCard, HoverCardContent, UiHoverCardTrigger],
  template: `
    <dz-hover-card [delay]="0" [closeDelay]="0">
      <button uiHoverCardTrigger type="button" class="ui-hover-card__trigger">Account</button>
      <dz-hover-card-content>
        <p>Preview</p>
      </dz-hover-card-content>
    </dz-hover-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AsChildHost {}

@Component({
  selector: "dz-hover-card-open-test",
  imports: [HoverCard, HoverCardTrigger, HoverCardContent],
  template: `
    <dz-hover-card [delay]="0" [closeDelay]="0" [open]="open()">
      <dz-hover-card-trigger href="/account">Account</dz-hover-card-trigger>
      <dz-hover-card-content>
        <p>Controlled preview</p>
      </dz-hover-card-content>
    </dz-hover-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OpenHost {
  readonly open = signal(false);
}

function contentOf(fixture: ReturnType<typeof TestBed.createComponent<TestHost>>) {
  return fixture.nativeElement.querySelector("dz-hover-card-content div") as HTMLElement;
}

function pointerLeave(element: HTMLElement) {
  const event = new Event("pointerleave") as Event & {
    clientX: number;
    clientY: number;
    pointerType: string;
  };
  Object.assign(event, { clientX: 1000, clientY: 1000, pointerType: "mouse" });
  element.dispatchEvent(event);
}

describe("HoverCard", () => {
  it("opens on hover and keeps the link as its trigger", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLElement;
    const content = contentOf(fixture);
    expect(link.className).toBe("ui-hover-card__trigger");
    expect(link.getAttribute("href")).toBe("/team");
    expect(content.hasAttribute("data-open")).toBe(false);
    await userEvent.hover(link);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(true);
    });
    expect(content.classList.contains("ui-hover-card__content")).toBe(true);
    expect(content.classList.contains("own")).toBe(true);
    expect(content.textContent?.trim()).toBe("Join the team page");
  });

  it("keeps the card closed until hover and forwards link attributes", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("href", "/account");
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLElement;
    expect(link.getAttribute("href")).toBe("/account");
    expect(contentOf(fixture).hasAttribute("data-open")).toBe(false);
  });

  it("opens and closes when the open prop toggles", async () => {
    TestBed.configureTestingModule({ imports: [OpenHost] });
    const fixture = TestBed.createComponent(OpenHost);
    fixture.detectChanges();
    const content = fixture.nativeElement.querySelector("dz-hover-card-content div") as HTMLElement;
    expect(content.hasAttribute("data-open")).toBe(false);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(true);
    });
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(false);
    });
    expect(content.textContent?.trim()).toBe("Controlled preview");
  });

  it("closes when the pointer leaves", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLElement;
    const content = contentOf(fixture);
    await userEvent.hover(link);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(true);
    });
    pointerLeave(link);
    pointerLeave(content);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(false);
    });
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    const content = contentOf(fixture);
    await userEvent.hover(fixture.nativeElement.querySelector("a"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(true);
    });
    expect(content.className).toBe("own");
    expect(content.textContent?.trim()).toBe("Join the team page");
  });

  it("renders a custom trigger through asChild", async () => {
    const fixture = TestBed.createComponent(AsChildHost);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector("button") as HTMLElement;
    expect(button.className).toBe("ui-hover-card__trigger");
    const content = fixture.nativeElement.querySelector("dz-hover-card-content div") as HTMLElement;
    await userEvent.hover(button);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(content.hasAttribute("data-open")).toBe(true);
    });
  });
});
