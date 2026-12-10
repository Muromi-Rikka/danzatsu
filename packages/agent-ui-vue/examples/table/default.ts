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
  ["Migrate users table", "Claude Opus 5.5", "Waiting"],
  ["Clean up CRM contacts", "Llama 5 8B", "Failed"],
  ["Review PR #482", "DeepSeek V4", "Running"],
  ["Weekly metrics digest", "Llama 5 8B", "Done"],
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Table, null, {
        default: () => [
          h(TableHeader, null, {
            default: () =>
              h(TableRow, null, {
                default: () => [
                  h(TableHead, null, { default: () => "Task" }),
                  h(TableHead, null, { default: () => "Agent" }),
                  h(TableHead, null, { default: () => "Status" }),
                ],
              }),
          }),
          h(TableBody, null, {
            default: () =>
              ROWS.map(([task, agent, status]) =>
                h(
                  TableRow,
                  { key: task },
                  {
                    default: () => [
                      h(TableCell, null, { default: () => task }),
                      h(TableCell, null, { default: () => agent }),
                      h(TableCell, null, { default: () => status }),
                    ],
                  },
                ),
              ),
          }),
        ],
      });
  },
});
