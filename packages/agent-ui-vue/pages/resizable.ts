import { defineComponent, h } from "vue";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-vue/resizable";

const panel = {
  display: "grid",
  alignContent: "start",
  gap: "8px",
  height: "100%",
  padding: "16px",
  fontSize: "13px",
};

const files: readonly (readonly [string, string])[] = [
  ["migration_0042.sql", "+214"],
  ["users.ts", "+38 −12"],
  ["accounts.ts", "+61 −4"],
  ["README.md", "+9"],
  ["schema.sql", "+17 −2"],
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        "div",
        {
          style: {
            width: "100%",
            maxWidth: "760px",
            height: "420px",
            border: "1px solid var(--dz-border, #e5e5e5)",
            borderRadius: "10px",
            overflow: "hidden",
          },
        },
        [
          h(ResizablePanelGroup, null, {
            default: () => [
              h(
                ResizablePanel,
                { defaultSize: 32, minSize: 18 },
                {
                  default: () =>
                    h("div", { style: { ...panel, background: "var(--dz-subtle, #fafafa)" } }, [
                      h(
                        "span",
                        { style: { fontWeight: 600, marginBottom: "4px" } },
                        "Changed files",
                      ),
                      ...files.map(([name, meta]) =>
                        h(
                          "div",
                          {
                            key: name,
                            style: {
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "12px",
                              color: "var(--dz-muted, #52525b)",
                            },
                          },
                          [h("span", null, name), h("span", null, meta)],
                        ),
                      ),
                    ]),
                },
              ),
              h(ResizableHandle, { withHandle: true }),
              h(
                ResizablePanel,
                { defaultSize: 68 },
                {
                  default: () =>
                    h(
                      "div",
                      {
                        style: {
                          ...panel,
                          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                        },
                      },
                      [
                        h(
                          "span",
                          { style: { color: "var(--dz-muted, #71717a)" } },
                          "migration_0042.sql",
                        ),
                        h("span", null, "+ create table accounts ("),
                        h("span", null, "+ \u00A0\u00A0id uuid primary key,"),
                        h("span", null, "+ \u00A0\u00A0email text not null unique,"),
                        h("span", null, "+ \u00A0\u00A0created_at timestamptz not null"),
                        h("span", null, "+ );"),
                        h("span", null, " "),
                        h(
                          "span",
                          { style: { color: "var(--dz-muted, #71717a)" } },
                          "Drag the handle, or focus it and press an arrow key.",
                        ),
                      ],
                    ),
                },
              ),
            ],
          }),
        ],
      );
  },
});
