import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui/avatar";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 520 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Avatar size="lg" aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge />
        </Avatar>
        <div style={{ display: "grid", gap: 2 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Ada Lovelace</span>
          <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
            Orchestrator · online
          </span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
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
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          4 agents in this run
        </span>
      </div>
    </div>
  );
}
