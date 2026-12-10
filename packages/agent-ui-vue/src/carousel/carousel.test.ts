import { describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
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

const Example = defineComponent({
  name: "Example",
  props: {
    onPageChange: { type: Function, default: undefined },
    slidesPerPage: { type: [Number, String], default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props) {
    return () =>
      h(
        Carousel,
        {
          "aria-label": "Featured",
          onPageChange: props.onPageChange as ((page: number) => void) | undefined,
          slidesPerPage: props.slidesPerPage as number | "auto" | undefined,
          unstyled: props.unstyled,
          className: props.className,
        },
        {
          default: () => [
            h(
              CarouselContent,
              { unstyled: props.unstyled, className: props.unstyled ? "own-content" : undefined },
              {
                default: () => [
                  h(
                    CarouselItem,
                    {
                      style: { width: 300 },
                      unstyled: props.unstyled,
                      className: props.unstyled ? "own-item" : undefined,
                    },
                    { default: () => "One" },
                  ),
                  h(CarouselItem, { style: { width: 300 } }, { default: () => "Two" }),
                  h(CarouselItem, { style: { width: 300 } }, { default: () => "Three" }),
                ],
              },
            ),
            props.unstyled ? null : h(CarouselPrevious),
            props.unstyled ? null : h(CarouselNext),
          ],
        },
      );
  },
});

describe("Carousel", () => {
  it("renders the root, viewport, content and item classes", () => {
    const mounted = render(Example);
    const container = mounted.container;
    const root = container.querySelector(".ui-carousel");
    expect(root).not.toBeNull();
    expect(container.querySelector(".ui-carousel__viewport")).not.toBeNull();
    expect(container.querySelector(".ui-carousel__content")).not.toBeNull();
    expect(container.querySelector(".ui-carousel__item")).not.toBeNull();
  });

  it("has previous and next controls", async () => {
    const user = userEvent.setup();
    const view = render(Example);
    const next = screen.getByRole("button", { name: "Next slide" });
    const previous = screen.getByRole("button", { name: "Previous slide" });
    expect(next).not.toBeNull();
    expect(previous).not.toBeNull();
    await user.click(next);
    await user.click(previous);
    expect(view.container.querySelector(".ui-carousel")).not.toBeNull();
  });

  it("pages forward with Next and back with Previous", async () => {
    const restore = stubCarouselLayout();
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const view = render(Example, {
      props: { onPageChange, slidesPerPage: 1 },
    });
    const container = view.container;
    // jsdom gives every slide offset 0; spread them so the carousel can page.
    Array.from(container.querySelectorAll(".ui-carousel__item")).forEach((item, index) => {
      Object.defineProperty(item, "offsetLeft", { configurable: true, value: index * SLIDE });
    });
    await view.rerender({ onPageChange, slidesPerPage: 2 });
    await view.rerender({ onPageChange, slidesPerPage: 1 });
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
    render(Example, { props: { unstyled: true, className: "own-carousel" } });
    expect(document.querySelector(".own-carousel")?.className).toBe("own-carousel");
    expect(document.querySelector(".own-content")?.className).toBe("own-content");
  });
});
