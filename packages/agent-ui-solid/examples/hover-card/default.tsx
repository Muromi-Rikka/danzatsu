import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui-solid/hover-card";

export default function Example() {
  return (
    <HoverCard>
      <HoverCardTrigger>@mira</HoverCardTrigger>
      <HoverCardContent>
        <strong>Mira Chen</strong>
        <p style={{ margin: "4px 0 0", opacity: 0.7 }}>
          Reviewing agent runs for the platform team.
        </p>
      </HoverCardContent>
    </HoverCard>
  );
}
