import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@danzatsu/agent-ui/resizable";

const panel = {
  display: "grid",
  alignContent: "start",
  gap: 8,
  height: "100%",
  padding: 16,
  fontSize: 13,
};

const files = [
  ["migration_0042.sql", "+214"],
  ["users.ts", "+38 −12"],
  ["accounts.ts", "+61 −4"],
  ["README.md", "+9"],
  ["schema.sql", "+17 −2"],
];

export default function Page() {
  return (
    <div
      style={{
        width: "100%",
        maxWidth: 760,
        height: 420,
        border: "1px solid var(--dz-border, #e5e5e5)",
        borderRadius: 10,
        overflow: "hidden",
      }}
    >
      <ResizablePanelGroup>
        <ResizablePanel defaultSize={32} minSize={18}>
          <div style={{ ...panel, background: "var(--dz-subtle, #fafafa)" }}>
            <span style={{ fontWeight: 600, marginBottom: 4 }}>Changed files</span>
            {files.map(([name, meta]) => (
              <div
                key={name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  color: "var(--dz-muted, #52525b)",
                }}
              >
                <span>{name}</span>
                <span>{meta}</span>
              </div>
            ))}
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={68}>
          <div style={{ ...panel, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            <span style={{ color: "var(--dz-muted, #71717a)" }}>migration_0042.sql</span>
            <span>+ create table accounts (</span>
            <span>+ &nbsp;&nbsp;id uuid primary key,</span>
            <span>+ &nbsp;&nbsp;email text not null unique,</span>
            <span>+ &nbsp;&nbsp;created_at timestamptz not null</span>
            <span>+ );</span>
            <span> </span>
            <span style={{ color: "var(--dz-muted, #71717a)" }}>
              Drag the handle, or focus it and press an arrow key.
            </span>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
