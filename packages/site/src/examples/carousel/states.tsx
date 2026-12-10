import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui/carousel";

const SLIDES = ["Plan", "Act", "Review"];

export default function Example() {
  return (
    <Carousel
      aria-label="Agent run steps"
      orientation="vertical"
      style={{ width: 240, height: 240 }}
    >
      <CarouselContent>
        {SLIDES.map((slide, index) => (
          <CarouselItem key={slide}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: 200,
                border: "1px solid var(--dz-border, #e5e5e5)",
                borderRadius: 12,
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
