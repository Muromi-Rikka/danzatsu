import { defineComponent, h } from "vue";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-vue/dialog";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Dialog, null, {
        default: () => [
          h(DialogTrigger, null, { default: () => "Open dialog" }),
          h(DialogContent, null, {
            default: () => [
              h(DialogHeader, null, {
                default: () => [
                  h(DialogTitle, null, { default: () => "Edit profile" }),
                  h(DialogDescription, null, {
                    default: () => "Update the display name and visibility of this workspace.",
                  }),
                ],
              }),
              h(DialogFooter, null, {
                default: () => [
                  h(DialogClose, null, { default: () => "Cancel" }),
                  h(DialogClose, null, { default: () => "Save changes" }),
                ],
              }),
            ],
          }),
        ],
      });
  },
});
