import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui-solid/hover-card";

export default function Example() {
  return (
    <HoverCard>
      <HoverCardTrigger>@sam</HoverCardTrigger>
      <HoverCardContent side="left" align="end">
        <strong>Sam Ito</strong>
        <p style={{ margin: "4px 0 0", opacity: 0.7 }}>
          Maintains the checkout agent and its handoff rules.
        </p>
      </HoverCardContent>
    </HoverCard>
  );
}
