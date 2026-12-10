import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui/hover-card";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 460 }}>
      <div
        style={{
          border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
          borderRadius: 12,
          padding: 20,
          display: "grid",
          gap: 14,
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>Reviewers</div>
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                background: "var(--dz-subtle, rgba(0, 0, 0, 0.08))",
                display: "grid",
                placeItems: "center",
                fontSize: 12,
              }}
            >
              MC
            </span>
            <HoverCard>
              <HoverCardTrigger>@mira</HoverCardTrigger>
              <HoverCardContent>
                <strong>Mira Chen</strong>
                <p style={{ margin: "4px 0 0", opacity: 0.7 }}>
                  Reviews agent runs for the platform team and owns the approval rules.
                </p>
              </HoverCardContent>
            </HoverCard>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                background: "var(--dz-subtle, rgba(0, 0, 0, 0.08))",
                display: "grid",
                placeItems: "center",
                fontSize: 12,
              }}
            >
              SI
            </span>
            <span style={{ fontSize: 14 }}>@sam · checkout agent</span>
          </div>
        </div>
      </div>
    </div>
  );
}
