import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";

@Component({
  selector: "dz-card-test",
  imports: [Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter],
  template: `
    <dz-card [size]="size()" [unstyled]="unstyled()" [className]="className()">
      <dz-card-header [unstyled]="unstyled()" [className]="unstyled() ? 'own-header' : ''">
        <dz-card-title>Title</dz-card-title>
        <dz-card-description>Description</dz-card-description>
        <dz-card-action>Action</dz-card-action>
      </dz-card-header>
      <dz-card-content>Content</dz-card-content>
      <dz-card-footer>Footer</dz-card-footer>
    </dz-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly size = input<"default" | "sm">("default");
  readonly unstyled = input(false);
  readonly className = input("");
}

describe("Card", () => {
  it("renders every part with its class", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-card__title")?.textContent).toContain("Title");
    expect(element.querySelector(".ui-card__description")).not.toBeNull();
    expect(element.querySelector(".ui-card__action")).not.toBeNull();
    expect(element.querySelector(".ui-card__content")).not.toBeNull();
    expect(element.querySelector(".ui-card__footer")).not.toBeNull();
    expect(element.querySelector(".ui-card__header")).not.toBeNull();
    expect(element.querySelector(".ui-card")).not.toBeNull();
  });

  it("renders the compact size as a data attribute", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("size", "sm");
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector(".ui-card");
    expect(card.getAttribute("data-size")).toBe("sm");
    expect(card.className).toBe("ui-card");
  });

  it("reacts when the size changes after render", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const card = (fixture.nativeElement as HTMLElement).querySelector(".ui-card")!;
    expect(card.getAttribute("data-size")).toBe("default");
    fixture.componentRef.setInput("size", "sm");
    fixture.detectChanges();
    expect(card.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const card = element.querySelector(".own");
    expect(card).not.toBeNull();
    expect(card?.classList.contains("ui-card")).toBe(false);
    expect(card?.hasAttribute("data-size")).toBe(false);
    expect(element.querySelector(".own-header")).not.toBeNull();
    expect(element.querySelector(".ui-card__header")).toBeNull();
  });
});
