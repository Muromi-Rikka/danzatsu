import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@danzatsu/agent-ui-solid/accordion";

export default function Example() {
  return (
    <Accordion type="multiple" defaultValue={["model", "budget"]}>
      <AccordionItem value="model">
        <AccordionTrigger>Which model runs the agent?</AccordionTrigger>
        <AccordionContent>Claude Sonnet, with Opus for the planning step.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="budget">
        <AccordionTrigger>What is the run budget?</AccordionTrigger>
        <AccordionContent>Four dollars per run, with a warning at eighty percent.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="approvals">
        <AccordionTrigger>Which actions need approval?</AccordionTrigger>
        <AccordionContent>Writes, deploys and anything that spends money.</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
