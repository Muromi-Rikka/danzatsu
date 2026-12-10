import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui-angular/accordion";

@Component({
  selector: "dz-page",
  imports: [Accordion, AccordionItem, AccordionTrigger, AccordionContent],
  template: `
    <div style="width: 100%; max-width: 440px">
      <dz-accordion type="single" [collapsible]="true" [defaultValue]="open">
        <dz-accordion-item value="model">
          <dz-accordion-trigger>Which model runs the agent?</dz-accordion-trigger>
          <dz-accordion-content>
            Claude Sonnet writes the code, Opus plans and reviews.
          </dz-accordion-content>
        </dz-accordion-item>
        <dz-accordion-item value="budget">
          <dz-accordion-trigger>What is the run budget?</dz-accordion-trigger>
          <dz-accordion-content>
            Four dollars per run, with a warning at eighty percent.
          </dz-accordion-content>
        </dz-accordion-item>
        <dz-accordion-item value="approvals">
          <dz-accordion-trigger>Which actions need approval?</dz-accordion-trigger>
          <dz-accordion-content
            >Writes, deploys and anything that spends money.</dz-accordion-content
          >
        </dz-accordion-item>
      </dz-accordion>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly open = ["model"];
}
