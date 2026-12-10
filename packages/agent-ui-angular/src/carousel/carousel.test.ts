import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "./carousel";

const SLIDE = 300;

function originalRect(this: Element): DOMRect {
  return Element.prototype.getBoundingClientRect.call(this);
}

function rect(x: number, width: number): DOMRect {
  return {
    x,
    y: 0,
    width,
    height: 200,
    top: 0,
    right: x + width,
    bottom: 200,
    left: x,
    toJSON: () => ({}),
  };
}

/** jsdom lays nothing out; give the carousel slides real boxes so it can page. */
function stubCarouselLayout() {
  const clientWidth = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
  const scrollWidth = Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth");
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return this.classList.contains("ui-carousel__viewport") ? SLIDE : 0;
    },
  });
  Object.defineProperty(Element.prototype, "scrollWidth", {
    configurable: true,
    get(this: Element) {
      return this.classList.contains("ui-carousel__viewport") ? SLIDE * 3 : 0;
    },
  });
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.classList.contains("ui-carousel__viewport")) {
      return rect(0, SLIDE);
    }
    if (this.classList.contains("ui-carousel__item")) {
      const items = Array.from(document.querySelectorAll(".ui-carousel__item"));
      return rect(items.indexOf(this) * SLIDE, SLIDE);
    }
    return originalRect.call(this);
  };
  return () => {
    Element.prototype.getBoundingClientRect = originalRect;
    if (clientWidth) Object.defineProperty(Element.prototype, "clientWidth", clientWidth);
    if (scrollWidth) Object.defineProperty(Element.prototype, "scrollWidth", scrollWidth);
  };
}

@Component({
  selector: "dz-carousel-test",
  imports: [Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious],
  template: `
    <dz-carousel
      aria-label="Featured"
      [slidesPerPage]="slidesPerPage()"
      [unstyled]="unstyled()"
      [className]="className()"
      (onPageChange)="page.set($event); changes.set(changes() + 1)"
    >
      <dz-carousel-content [unstyled]="unstyled()" [className]="unstyled() ? 'own-content' : ''">
        <dz-carousel-item [unstyled]="unstyled()" [className]="unstyled() ? 'own-item' : ''"
          >One</dz-carousel-item
        >
        <dz-carousel-item>Two</dz-carousel-item>
        <dz-carousel-item>Three</dz-carousel-item>
      </dz-carousel-content>
      <dz-carousel-previous />
      <dz-carousel-next />
    </dz-carousel>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly slidesPerPage = input<number>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly page = signal(0);
  readonly changes = signal(0);
}

describe("Carousel", () => {
  it("renders the root, viewport, content and item classes", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-carousel")).not.toBeNull();
    expect(element.querySelector(".ui-carousel__viewport")).not.toBeNull();
    expect(element.querySelector(".ui-carousel__content")).not.toBeNull();
    expect(element.querySelector(".ui-carousel__item")).not.toBeNull();
  });

  it("has previous and next controls", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const next = fixture.nativeElement.querySelector('[aria-label="Next slide"]');
    const previous = fixture.nativeElement.querySelector('[aria-label="Previous slide"]');
    expect(next).not.toBeNull();
    expect(previous).not.toBeNull();
    await user.click(next);
    fixture.detectChanges();
    await user.click(previous);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-carousel")).not.toBeNull();
  });

  it("pages forward with Next and back with Previous", async () => {
    const restore = stubCarouselLayout();
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("slidesPerPage", 1);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    // jsdom gives every slide offset 0; spread them so the carousel can page.
    Array.from(element.querySelectorAll(".ui-carousel__item")).forEach((item, index) => {
      Object.defineProperty(item, "offsetLeft", { configurable: true, value: index * SLIDE });
    });
    fixture.componentRef.setInput("slidesPerPage", 2);
    fixture.detectChanges();
    fixture.componentRef.setInput("slidesPerPage", 1);
    fixture.detectChanges();
    const next = element.querySelector('[aria-label="Next slide"]') as HTMLButtonElement;
    await vi.waitFor(() => expect(next.hasAttribute("data-disabled")).toBe(false));
    await user.click(next);
    await vi.waitFor(() => expect(fixture.componentInstance.page()).toBe(2));
    const previous = element.querySelector('[aria-label="Previous slide"]') as HTMLButtonElement;
    await user.click(previous);
    await vi.waitFor(() => expect(fixture.componentInstance.page()).toBe(1));
    expect(fixture.componentInstance.changes()).toBe(2);
    restore();
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own-carousel");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".own-carousel")?.className).toBe("own-carousel");
    expect(element.querySelector(".own-content")).not.toBeNull();
    expect(element.querySelector(".ui-carousel")).toBeNull();
  });
});
