import { defineComponent, h } from "vue";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui-vue/table";

const ROWS = [
  ["Migrate users table", "Claude Opus 5.5", "48,210 rows", "6m 48s"],
  ["Clean up CRM contacts", "Llama 5 8B", "1,312 rows", "2m 41s"],
  ["Review PR #482", "DeepSeek V4", "12 files", "3m 12s"],
  ["Weekly metrics digest", "Llama 5 8B", "3 dashboards", "4m 12s"],
  ["Release notes v2.4", "DeepSeek V4", "23 pull requests", "1m 18s"],
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px" } }, [
        h(Table, null, {
          default: () => [
            h(TableHeader, null, {
              default: () =>
                h(TableRow, null, {
                  default: () => [
                    h(TableHead, null, { default: () => "Task" }),
                    h(TableHead, null, { default: () => "Agent" }),
                    h(TableHead, null, { default: () => "Work done" }),
                    h(TableHead, null, { default: () => "Duration" }),
                  ],
                }),
            }),
            h(TableBody, null, {
              default: () =>
                ROWS.map(([task, agent, work, duration]) =>
                  h(
                    TableRow,
                    { key: task },
                    {
                      default: () => [
                        h(TableCell, null, { default: () => task }),
                        h(TableCell, null, { default: () => agent }),
                        h(TableCell, null, { default: () => work }),
                        h(TableCell, null, { default: () => duration }),
                      ],
                    },
                  ),
                ),
            }),
          ],
        }),
      ]);
  },
});
