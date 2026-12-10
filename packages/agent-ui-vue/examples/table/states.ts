import { defineComponent, h } from "vue";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui-vue/table";

const ROWS = [
  ["Migrate users table", "48,210 rows", "6m 48s"],
  ["Clean up CRM contacts", "1,312 rows", "2m 41s"],
  ["Review PR #482", "12 files", "3m 12s"],
  ["Weekly metrics digest", "3 dashboards", "4m 12s"],
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Table, null, {
        default: () => [
          h(TableCaption, null, { default: () => "Runs from the last hour" }),
          h(TableHeader, null, {
            default: () =>
              h(TableRow, null, {
                default: () => [
                  h(TableHead, null, { default: () => "Task" }),
                  h(TableHead, null, { default: () => "Work done" }),
                  h(TableHead, null, { default: () => "Duration" }),
                ],
              }),
          }),
          h(TableBody, null, {
            default: () => [
              h(
                TableRow,
                { "data-state": "selected" },
                {
                  default: () => [
                    h(TableCell, null, { default: () => "Migrate users table" }),
                    h(TableCell, null, { default: () => "48,210 rows" }),
                    h(TableCell, null, { default: () => "6m 48s" }),
                  ],
                },
              ),
              ...ROWS.slice(1).map(([task, work, duration]) =>
                h(
                  TableRow,
                  { key: task },
                  {
                    default: () => [
                      h(TableCell, null, { default: () => task }),
                      h(TableCell, null, { default: () => work }),
                      h(TableCell, null, { default: () => duration }),
                    ],
                  },
                ),
              ),
            ],
          }),
          h(TableFooter, null, {
            default: () =>
              h(TableRow, null, {
                default: () => [
                  h(TableCell, null, { default: () => "4 runs" }),
                  h(TableCell, null, { default: () => "49,534 rows" }),
                  h(TableCell, null, { default: () => "16m 53s" }),
                ],
              }),
          }),
        ],
      });
  },
});
