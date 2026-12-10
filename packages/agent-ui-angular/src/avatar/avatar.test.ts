import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
  type AvatarSize,
} from "./avatar";

@Component({
  selector: "dz-avatar-test",
  imports: [Avatar, AvatarImage, AvatarFallback, AvatarBadge, AvatarGroup],
  template: `
    <dz-avatar
      [size]="size()"
      [unstyled]="unstyled()"
      [className]="className()"
      [ariaLabel]="label()"
    >
      <dz-avatar-image src="/ada.png" alt="Ada" />
      <dz-avatar-fallback [unstyled]="unstyled()">CN</dz-avatar-fallback>
      <dz-avatar-badge [unstyled]="unstyled()" [className]="badgeClass()" />
    </dz-avatar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly size = input<AvatarSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly badgeClass = input("");
  readonly label = input("Ada Lovelace");
}

function render() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

@Component({
  selector: "dz-avatar-group-test",
  imports: [Avatar, AvatarFallback, AvatarGroup],
  template: `
    <dz-avatar-group>
      <dz-avatar ariaLabel="Ada Lovelace">
        <dz-avatar-fallback>AL</dz-avatar-fallback>
      </dz-avatar>
      <dz-avatar ariaLabel="Grace Hopper">
        <dz-avatar-fallback>GH</dz-avatar-fallback>
      </dz-avatar>
    </dz-avatar-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class GroupHost {}

describe("Avatar", () => {
  it("renders the default size and its fallback", () => {
    const fixture = render();
    const avatar = (fixture.nativeElement as HTMLElement).querySelector(
      ".ui-avatar, .own",
    ) as HTMLElement;
    expect(avatar.className).toBe("ui-avatar");
    expect(avatar.getAttribute("data-size")).toBe("default");
    expect(avatar.getAttribute("aria-label")).toBe("Ada Lovelace");
    expect(avatar.querySelector(".ui-avatar__fallback")?.textContent?.trim()).toBe("CN");
  });

  it("renders the small and large sizes", () => {
    const fixture = render();
    fixture.componentRef.setInput("size", "sm");
    fixture.detectChanges();
    const avatar = (fixture.nativeElement as HTMLElement).querySelector(
      ".ui-avatar, .own",
    ) as HTMLElement;
    expect(avatar.getAttribute("data-size")).toBe("sm");

    fixture.componentRef.setInput("size", "lg");
    fixture.detectChanges();
    expect(avatar.getAttribute("data-size")).toBe("lg");
  });

  it("renders the image, badge and group markup", () => {
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    const image = element.querySelector(".ui-avatar__image") as HTMLImageElement;
    expect(image.getAttribute("alt")).toBe("Ada");
    expect(element.querySelector(".ui-avatar__badge")).not.toBeNull();

    const groupFixture = TestBed.createComponent(GroupHost);
    groupFixture.detectChanges();
    const groupElement = groupFixture.nativeElement as HTMLElement;
    expect(groupElement.querySelector(".ui-avatar__group")).not.toBeNull();
    expect(groupElement.querySelectorAll(".ui-avatar").length).toBe(2);
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = render();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("badgeClass", "own-badge");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const avatar = element.querySelector(".ui-avatar, .own") as HTMLElement;
    expect(avatar.className).toBe("own");
    expect(avatar.hasAttribute("data-size")).toBe(false);
    expect(element.querySelector(".own-badge")?.className).toBe("own-badge");
  });

  it("keeps the caller's class next to the avatar class", () => {
    const fixture = render();
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const avatar = (fixture.nativeElement as HTMLElement).querySelector(
      ".ui-avatar, .own",
    ) as HTMLElement;
    expect(avatar.className).toBe("ui-avatar own");
  });
});
