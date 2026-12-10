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
          h(AlertDialogTrigger, null, { default: () => "Publish release" }),
          h(AlertDialogContent, null, {
            default: () => [
              h(AlertDialogHeader, null, {
                default: () => [
                  h(AlertDialogTitle, null, { default: () => "Publish this release?" }),
                  h(AlertDialogDescription, null, {
                    default: () => "The release becomes available to every workspace immediately.",
                  }),
                ],
              }),
              h(AlertDialogFooter, null, {
                default: () => [
                  h(AlertDialogCancel, null, { default: () => "Cancel" }),
                  h(AlertDialogAction, null, { default: () => "Publish" }),
                ],
              }),
            ],
          }),
        ],
      });
  },
});
