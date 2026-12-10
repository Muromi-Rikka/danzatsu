import { defineComponent, h } from "vue";
import { ScrollArea } from "@danzatsu/agent-ui-vue/scroll-area";

const entries: readonly (readonly [string, string])[] = [
  ["09:41:02", "Started the migrate step"],
  ["09:41:07", "Read schema and 14 migrations"],
  ["09:41:19", "Wrote migration 0042_split_users"],
  ["09:41:31", "Dry run on staging – no errors"],
  ["09:42:04", "Waiting on approval"],
  ["09:42:38", "Approval granted by Dana"],
  ["09:42:40", "Migrated 18,240 rows in batches of 500"],
  ["09:43:11", "Rebuilt the accounts index"],
  ["09:43:28", "Verified counts on both tables"],
  ["09:43:52", "Backfilled profile rows from users"],
  ["09:44:03", "Dropped the mirrored columns"],
  ["09:44:21", "Ran the test suite – 214 passed"],
  ["09:44:40", "Deployed to production"],
  ["09:44:44", "Watching the error rate for 10 minutes"],
  ["09:45:01", "Error rate back to baseline"],
  ["09:45:12", "Closed the run"],
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        ScrollArea,
        {
          style: {
            width: "100%",
            maxWidth: "480px",
            height: "380px",
            border: "1px solid var(--dz-border, #e5e5e5)",
            borderRadius: "10px",
          },
        },
        {
          default: () =>
            h("div", { style: { padding: "16px" } }, [
              h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Run log"),
              h(
                "div",
                { style: { display: "grid", gap: "8px", marginTop: "12px", fontSize: "12px" } },
                [
                  ...entries.map(([time, text]) =>
                    h("div", { key: time, style: { display: "flex", gap: "12px" } }, [
                      h(
                        "span",
                        {
                          style: {
                            color: "var(--dz-muted, #71717a)",
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                            flex: "none",
                          },
                        },
                        time,
                      ),
                      h("span", null, text),
                    ]),
                  ),
                ],
              ),
            ]),
        },
      );
  },
});
