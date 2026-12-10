import { defineComponent, h, shallowRef } from "vue";
import { ChatComposer, type ComposerApp } from "@danzatsu/agent-ui-blocks-vue/chat-composer";

const GmailMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", { width: "24", height: "24", fill: "#f1f3f4" }),
    h("path", {
      d: "M4 18V8l8 6 8-6v10",
      fill: "none",
      stroke: "#c5221f",
      "stroke-width": "2.2",
    }),
  ]);

const NotionMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", { width: "24", height: "24", fill: "#111" }),
    h("path", { d: "M7 17V7l4 2 6-2v10", fill: "none", stroke: "#fff", "stroke-width": "2" }),
  ]);

const APPS: ComposerApp[] = [
  { id: "gmail", name: "Gmail", Logo: GmailMark },
  { id: "notion", name: "Notion", Logo: NotionMark },
];

const FOLDERS = ["Website relaunch", "Hiring", "Research"];

export default defineComponent({
  name: "Example",
  setup() {
    const folder = shallowRef<string | null>("Research");
    const apps = shallowRef<string[]>(["gmail"]);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(ChatComposer, {
          folders: FOLDERS,
          folder: "Research",
          onFolderChange: (next: string) => {
            folder.value = next;
          },
          apps: APPS,
          connectedApps: ["gmail"],
          onAppsChange: (next: string[]) => {
            apps.value = next;
          },
        }),
        h(
          "p",
          null,
          `Folder: ${folder.value ?? "none"} · Apps: ${apps.value.length ? apps.value.join(", ") : "none"}`,
        ),
      ]);
  },
});
