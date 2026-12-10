import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui/avatar";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 24, width: "100%", maxWidth: 420 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Avatar size="lg" aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge />
        </Avatar>
        <div style={{ display: "grid", gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Ada Lovelace</span>
          <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
            Running billing sync
          </span>
        </div>
      </div>
      <AvatarGroup>
        <Avatar aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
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
    </div>
  );
}
