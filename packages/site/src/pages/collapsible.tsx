import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui/collapsible";

export default function Page() {
  return (
    <div style={{ width: "100%", maxWidth: 400 }}>
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Show run details</CollapsibleTrigger>
        <CollapsibleContent>
          <div style={{ display: "grid", gap: 8, paddingTop: 12 }}>
            <span>Tool calls: 14</span>
            <span>Approvals: 1</span>
            <span>Cached prompt: 82 percent</span>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
