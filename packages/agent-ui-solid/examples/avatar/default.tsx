import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-solid/avatar";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "520px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
        <Avatar size="lg" aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge />
        </Avatar>
        <div style={{ display: "grid", gap: "2px" }}>
          <span style={{ "font-size": "13px", "font-weight": 600 }}>Ada Lovelace</span>
          <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
            Orchestrator · online
          </span>
        </div>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
        <AvatarGroup>
          <Avatar aria-label="Grace Hopper">
            <AvatarFallback>GH</AvatarFallback>
          </Avatar>
          <Avatar aria-label="Linus Torvalds">
            <AvatarFallback>LT</AvatarFallback>
          </Avatar>
          <Avatar aria-label="Sam Altman">
            <AvatarFallback>SA</AvatarFallback>
          </Avatar>
        </AvatarGroup>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          4 agents in this run
        </span>
      </div>
    </div>
  );
}
