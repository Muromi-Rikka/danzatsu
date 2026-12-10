import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui/accordion";

export default function Page() {
  return (
    <div style={{ width: "100%", maxWidth: 420, padding: "0 8px", boxSizing: "border-box" }}>
      <Accordion type="single" collapsible defaultValue={["model"]}>
        <AccordionItem value="model">
          <AccordionTrigger>Which model runs the agent?</AccordionTrigger>
          <AccordionContent>
            Claude Sonnet writes the code, Opus plans and reviews.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="budget">
          <AccordionTrigger>What is the run budget?</AccordionTrigger>
          <AccordionContent>
            Four dollars per run, with a warning at eighty percent.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="approvals">
          <AccordionTrigger>Which actions need approval?</AccordionTrigger>
          <AccordionContent>Writes, deploys and anything that spends money.</AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
