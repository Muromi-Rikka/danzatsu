import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

function Example({
  onPageChange,
  slidesPerPage,
}: { onPageChange?: (page: number) => void; slidesPerPage?: number } = {}) {
  return (
    <Carousel aria-label="Featured" onPageChange={onPageChange} slidesPerPage={slidesPerPage}>
      <CarouselContent>
        <CarouselItem style={{ width: 300 }}>One</CarouselItem>
        <CarouselItem style={{ width: 300 }}>Two</CarouselItem>
        <CarouselItem style={{ width: 300 }}>Three</CarouselItem>
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );
}

describe("Carousel", () => {
  it("renders the root, viewport, content and item classes", () => {
    const { container } = render(<Example />);
    const root = container.querySelector(".ui-carousel");
    expect(root).not.toBeNull();
    expect(container.querySelector(".ui-carousel__viewport")).not.toBeNull();
    expect(container.querySelector(".ui-carousel__content")).not.toBeNull();
    expect(container.querySelector(".ui-carousel__item")).not.toBeNull();
  });

  it("has previous and next controls", async () => {
    const user = userEvent.setup();
    const { container } = render(<Example />);
    const next = screen.getByRole("button", { name: "Next slide" });
    const previous = screen.getByRole("button", { name: "Previous slide" });
    expect(next).not.toBeNull();
    expect(previous).not.toBeNull();
    await user.click(next);
    await user.click(previous);
    expect(container.querySelector(".ui-carousel")).not.toBeNull();
  });

  it("pages forward with Next and back with Previous", async () => {
    const restore = stubCarouselLayout();
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { container, rerender } = render(
      <Example onPageChange={onPageChange} slidesPerPage={1} />,
    );
    // jsdom gives every slide offset 0; spread them so the carousel can page.
    Array.from(container.querySelectorAll(".ui-carousel__item")).forEach((item, index) => {
      Object.defineProperty(item, "offsetLeft", { configurable: true, value: index * SLIDE });
    });
    rerender(<Example onPageChange={onPageChange} slidesPerPage={2} />);
    rerender(<Example onPageChange={onPageChange} slidesPerPage={1} />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Next slide" }).hasAttribute("data-disabled")).toBe(
        false,
      ),
    );
    await user.click(screen.getByRole("button", { name: "Next slide" }));
    await waitFor(() => expect(onPageChange).toHaveBeenCalled());
    expect(onPageChange.mock.calls[0]?.[0]).toBe(2);
    await user.click(screen.getByRole("button", { name: "Previous slide" }));
    await waitFor(() => expect(onPageChange).toHaveBeenCalledTimes(2));
    restore();
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    render(
      <Carousel aria-label="Featured" unstyled className="own-carousel">
        <CarouselContent unstyled className="own-content">
          <CarouselItem unstyled className="own-item">
            One
          </CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    expect(document.querySelector(".own-carousel")?.className).toBe("own-carousel");
    expect(document.querySelector(".own-content")?.className).toBe("own-content");
  });
});
