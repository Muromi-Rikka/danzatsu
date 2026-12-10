import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@danzatsu/agent-ui-angular/carousel";

@Component({
  selector: "dz-example",
  imports: [Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious],
  template: `
    <dz-carousel aria-label="Agent run steps" [slidesPerPage]="1" [style]="{ width: '320px' }">
      <dz-carousel-content>
        @for (slide of slides; track slide; let index = $index) {
          <dz-carousel-item>
            <div
              style="display: flex; align-items: center; justify-content: center; height: 160px; border: 1px solid var(--dz-border, #e5e5e5); border-radius: 12px"
            >
              {{ index + 1 }}. {{ slide }}
            </div>
          </dz-carousel-item>
        }
      </dz-carousel-content>
      <dz-carousel-previous />
      <dz-carousel-next />
    </dz-carousel>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly slides = ["Plan", "Act", "Review"];
}
