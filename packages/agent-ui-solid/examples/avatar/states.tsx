import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-solid/avatar";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
        <Avatar size="sm" aria-label="Sam">
          <AvatarFallback>SM</AvatarFallback>
        </Avatar>
        <Avatar aria-label="Ada Lovelace">
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
        <Avatar size="lg" aria-label="Grace Hopper">
          <AvatarFallback>GH</AvatarFallback>
          <AvatarBadge />
        </Avatar>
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
      </AvatarGroup>
    </div>
  );
}
