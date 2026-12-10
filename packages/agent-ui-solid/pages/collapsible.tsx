import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-solid/collapsible";

export default function Page() {
  return (
    <div style={{ width: "100%", "max-width": "400px" }}>
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Show run details</CollapsibleTrigger>
        <CollapsibleContent>
          <div style={{ display: "grid", gap: "8px", "padding-top": "12px" }}>
            <span>Tool calls: 14</span>
            <span>Approvals: 1</span>
            <span>Cached prompt: 82 percent</span>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
