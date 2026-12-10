import { defineComponent, h } from "vue";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui-vue/accordion";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Accordion,
        { type: "multiple", defaultValue: ["model", "budget"] },
        {
          default: () => [
            h(
              AccordionItem,
              { value: "model" },
              {
                default: () => [
                  h(AccordionTrigger, null, {
                    default: () => "Which model runs the agent?",
                  }),
                  h(AccordionContent, null, {
                    default: () => "Claude Sonnet, with Opus for the planning step.",
                  }),
                ],
              },
            ),
            h(
              AccordionItem,
              { value: "budget" },
              {
                default: () => [
                  h(AccordionTrigger, null, {
                    default: () => "What is the run budget?",
                  }),
                  h(AccordionContent, null, {
                    default: () => "Four dollars per run, with a warning at eighty percent.",
                  }),
                ],
              },
            ),
            h(
              AccordionItem,
              { value: "approvals" },
              {
                default: () => [
                  h(AccordionTrigger, null, {
                    default: () => "Which actions need approval?",
                  }),
                  h(AccordionContent, null, {
                    default: () => "Writes, deploys and anything that spends money.",
                  }),
                ],
              },
            ),
          ],
        },
      );
  },
});
