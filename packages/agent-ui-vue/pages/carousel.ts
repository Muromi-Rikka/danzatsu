import { defineComponent, h } from "vue";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui-vue/carousel";

const SLIDES = [
  { title: "Plan", body: "Read the repository and draft a plan." },
  { title: "Act", body: "Edit files and run the checks it can run." },
  { title: "Review", body: "Summarize the diff and ask for approval." },
  { title: "Ship", body: "Open the pull request and watch the deploy." },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "420px" } }, [
        h(
          Carousel,
          { "aria-label": "Agent run steps", slidesPerPage: 1 },
          {
            default: () => [
              h(CarouselContent, null, {
                default: () =>
                  SLIDES.map((slide, index) =>
                    h(
                      CarouselItem,
                      { key: slide.title },
                      {
                        default: () =>
                          h(
                            "div",
                            {
                              style: {
                                display: "grid",
                                alignContent: "center",
                                gap: "8px",
                                height: "220px",
                                padding: "24px",
                                border: "1px solid var(--dz-border, #e5e5e5)",
                                borderRadius: "12px",
                              },
                            },
                            [
                              h(
                                "span",
                                {
                                  style: {
                                    fontSize: "12px",
                                    color: "var(--dz-muted, rgba(0, 0, 0, 0.45))",
                                  },
                                },
                                `Step ${index + 1}`,
                              ),
                              h(
                                "span",
                                { style: { fontSize: "20px", fontWeight: 600 } },
                                slide.title,
                              ),
                              h("span", null, slide.body),
                            ],
                          ),
                      },
                    ),
                  ),
              }),
              h(CarouselPrevious),
              h(CarouselNext),
            ],
          },
        ),
      ]);
  },
});
