import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-solid/collapsible";

export default function Example() {
  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger>Show run details</CollapsibleTrigger>
      <CollapsibleContent>
        Fourteen tool calls, one approval and a cached prompt of 82 percent.
      </CollapsibleContent>
    </Collapsible>
  );
}
