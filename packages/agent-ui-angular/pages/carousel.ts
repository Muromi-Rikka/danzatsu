import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui-angular/carousel";

@Component({
  selector: "dz-page",
  imports: [Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious],
  template: `
    <div style="width: 100%; max-width: 420px">
      <dz-carousel aria-label="Agent run steps" [slidesPerPage]="1">
        <dz-carousel-content>
          @for (slide of slides; track slide.title; let index = $index) {
            <dz-carousel-item>
              <div
                style="display: grid; align-content: center; gap: 8px; height: 220px; padding: 24px; border: 1px solid var(--dz-border, #e5e5e5); border-radius: 12px"
              >
                <span style="font-size: 12px; color: var(--dz-muted, rgba(0,0,0,0.45))"
                  >Step {{ index + 1 }}</span
                >
                <span style="font-size: 20px; font-weight: 600">{{ slide.title }}</span>
                <span>{{ slide.body }}</span>
              </div>
            </dz-carousel-item>
          }
        </dz-carousel-content>
        <dz-carousel-previous />
        <dz-carousel-next />
      </dz-carousel>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly slides = [
    { title: "Plan", body: "Read the repository and draft a plan." },
    { title: "Act", body: "Edit files and run the checks it can run." },
    { title: "Review", body: "Summarize the diff and ask for approval." },
    { title: "Ship", body: "Open the pull request and watch the deploy." },
  ];
}
