import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-solid/avatar";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "24px", width: "100%", "max-width": "420px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "16px" }}>
        <Avatar size="lg" aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
          <AvatarBadge />
        </Avatar>
        <div style={{ display: "grid", gap: "2px" }}>
          <span style={{ "font-size": "15px", "font-weight": 600 }}>Ada Lovelace</span>
          <span style={{ "font-size": "13px", color: "rgba(0, 0, 0, 0.45)" }}>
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
