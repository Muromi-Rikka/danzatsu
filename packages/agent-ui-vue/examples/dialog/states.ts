import { defineComponent, h } from "vue";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-vue/dialog";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Dialog, null, {
        default: () =>
          h(
            DialogPortal,
            { inline: true },
            {
              default: () => [
                h(DialogTrigger, null, { default: () => "Open inline dialog" }),
                h(DialogContent, null, {
                  default: () => [
                    h(DialogHeader, null, {
                      default: () => [
                        h(DialogTitle, null, { default: () => "Archive project" }),
                        h(DialogDescription, null, {
                          default: () =>
                            "Move this project out of the active list. You can restore it later.",
                        }),
                      ],
                    }),
                    h(DialogFooter, null, {
                      default: () => [
                        h(DialogClose, null, { default: () => "Keep it" }),
                        h(DialogClose, null, { default: () => "Archive" }),
                      ],
                    }),
                  ],
                }),
              ],
            },
          ),
      });
  },
});
