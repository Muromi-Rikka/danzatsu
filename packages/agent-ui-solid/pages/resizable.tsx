import { For } from "solid-js";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-solid/resizable";

const panel = {
  display: "grid",
  "align-content": "start",
  gap: "8px",
  height: "100%",
  padding: "16px",
  "font-size": "13px",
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
        "max-width": "760px",
        height: "420px",
        border: "1px solid var(--dz-border, #e5e5e5)",
        "border-radius": "10px",
        overflow: "hidden",
      }}
    >
      <ResizablePanelGroup>
        <ResizablePanel defaultSize={32} minSize={18}>
          <div style={{ ...panel, background: "var(--dz-subtle, #fafafa)" }}>
            <span style={{ "font-weight": 600, "margin-bottom": "4px" }}>Changed files</span>
            <For each={files}>
              {([name, meta]) => (
                <div
                  style={{
                    display: "flex",
                    "justify-content": "space-between",
                    gap: "12px",
                    color: "var(--dz-muted, #52525b)",
                  }}
                >
                  <span>{name}</span>
                  <span>{meta}</span>
                </div>
              )}
            </For>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={68}>
          <div
            style={{
              ...panel,
              "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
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
