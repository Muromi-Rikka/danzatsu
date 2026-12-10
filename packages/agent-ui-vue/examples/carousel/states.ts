import { defineComponent, h } from "vue";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui-vue/carousel";

const SLIDES = ["Plan", "Act", "Review"];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Carousel,
        {
          "aria-label": "Agent run steps",
          orientation: "vertical",
          style: { width: "240px", height: "240px" },
        },
        {
          default: () => [
            h(CarouselContent, null, {
              default: () =>
                SLIDES.map((slide, index) =>
                  h(
                    CarouselItem,
                    { key: slide },
                    {
                      default: () =>
                        h(
                          "div",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              height: "200px",
                              border: "1px solid var(--dz-border, #e5e5e5)",
                              borderRadius: "12px",
                            },
                          },
                          `${index + 1}. ${slide}`,
                        ),
                    },
                  ),
                ),
            }),
            h(CarouselPrevious),
            h(CarouselNext),
          ],
        },
      );
  },
});
