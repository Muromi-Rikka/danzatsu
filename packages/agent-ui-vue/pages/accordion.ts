import { defineComponent, h } from "vue";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui-vue/accordion";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "440px" } }, [
        h(
          Accordion,
          { type: "single", collapsible: true, defaultValue: ["model"] },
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
                      default: () => "Claude Sonnet writes the code, Opus plans and reviews.",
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
        ),
      ]);
  },
});
