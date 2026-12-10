import { defineComponent, h } from "vue";
import { ScrollArea } from "@danzatsu/agent-ui-vue/scroll-area";

const steps = [
  "Read schema and 14 migrations",
  "Wrote migration 0042_split_users",
  "Dry run on staging – no errors",
  "Waiting on approval to run it on production",
  "Migrated 18,240 rows in batches of 500",
  "Rebuilt the accounts index",
  "Verified counts on both tables",
  "Backfilled profile rows from users",
  "Dropped the mirrored columns",
  "Ran the test suite – 214 passed",
  "Deployed to production",
  "Watching the error rate for 10 minutes",
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        ScrollArea,
        {
          style: {
            width: "100%",
            maxWidth: "340px",
            height: "220px",
            border: "1px solid #e5e5e5",
            borderRadius: "10px",
          },
        },
        {
          default: () =>
            h(
              "div",
              { style: { display: "grid", gap: "10px", padding: "12px", fontSize: "13px" } },
              [
                ...steps.map((step) =>
                  h(
                    "div",
                    {
                      key: step,
                      style: { paddingBottom: "10px", borderBottom: "1px solid #f0f0f0" },
                    },
                    step,
                  ),
                ),
              ],
            ),
        },
      );
  },
});
