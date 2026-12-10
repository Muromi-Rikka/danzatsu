import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui/carousel";

const SLIDES = [
  { title: "Plan", body: "Read the repository and draft a plan." },
  { title: "Act", body: "Edit files and run the checks it can run." },
  { title: "Review", body: "Summarize the diff and ask for approval." },
  { title: "Ship", body: "Open the pull request and watch the deploy." },
];

export default function Page() {
  return (
    <div style={{ width: "100%", maxWidth: 420 }}>
      <Carousel aria-label="Agent run steps" slidesPerPage={1}>
        <CarouselContent>
          {SLIDES.map((slide, index) => (
            <CarouselItem key={slide.title}>
              <div
                style={{
                  display: "grid",
                  alignContent: "center",
                  gap: 8,
                  height: 220,
                  padding: 24,
                  border: "1px solid var(--dz-border, #e5e5e5)",
                  borderRadius: 12,
                }}
              >
                <span style={{ fontSize: 12, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
                  Step {index + 1}
                </span>
                <span style={{ fontSize: 20, fontWeight: 600 }}>{slide.title}</span>
                <span>{slide.body}</span>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  );
}
