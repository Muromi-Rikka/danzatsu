import { defineComponent, h } from "vue";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@danzatsu/agent-ui-vue/alert-dialog";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(AlertDialog, null, {
        default: () => [
          h(AlertDialogTrigger, null, { default: () => "Delete workspace" }),
          h(
            AlertDialogContent,
            { size: "sm" },
            {
              default: () => [
                h(AlertDialogHeader, null, {
                  default: () => [
                    h(AlertDialogTitle, null, { default: () => "Delete this workspace?" }),
                    h(AlertDialogDescription, null, {
                      default: () =>
                        "All projects, runs and history are removed. This cannot be undone.",
                    }),
                  ],
                }),
                h(AlertDialogFooter, null, {
                  default: () => [
                    h(AlertDialogCancel, null, { default: () => "Cancel" }),
                    h(AlertDialogAction, { variant: "destructive" }, { default: () => "Delete" }),
                  ],
                }),
              ],
            },
          ),
        ],
      });
  },
});
