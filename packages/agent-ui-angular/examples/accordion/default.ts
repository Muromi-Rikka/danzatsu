import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui-angular/accordion";

@Component({
  selector: "dz-example",
  imports: [Accordion, AccordionItem, AccordionTrigger, AccordionContent],
  template: `
    <dz-accordion type="single" [collapsible]="true">
      <dz-accordion-item value="model">
        <dz-accordion-trigger>Which model runs the agent?</dz-accordion-trigger>
        <dz-accordion-content>Claude Sonnet, with Opus for the planning step.</dz-accordion-content>
      </dz-accordion-item>
      <dz-accordion-item value="budget">
        <dz-accordion-trigger>What is the run budget?</dz-accordion-trigger>
        <dz-accordion-content>
          Four dollars per run, with a warning at eighty percent.
        </dz-accordion-content>
      </dz-accordion-item>
    </dz-accordion>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
