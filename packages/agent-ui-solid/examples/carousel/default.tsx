import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui-solid/carousel";

const SLIDES = ["Plan", "Act", "Review"];

export default function Example() {
  return (
    <Carousel aria-label="Agent run steps" slidesPerPage={1} style={{ width: "320px" }}>
      <CarouselContent>
        {SLIDES.map((slide, index) => (
          <CarouselItem>
            <div
              style={{
                display: "flex",
                "align-items": "center",
                "justify-content": "center",
                height: "160px",
                border: "1px solid var(--dz-border, #e5e5e5)",
                "border-radius": "12px",
              }}
            >
              {index + 1}. {slide}
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );
}
