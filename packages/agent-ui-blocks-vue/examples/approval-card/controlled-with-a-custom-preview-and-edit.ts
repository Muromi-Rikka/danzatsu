import { defineComponent, h, shallowRef } from "vue";
import {
  ApprovalCard,
  type ApprovalDetail,
  type ApprovalStatus,
} from "@danzatsu/agent-ui-blocks-vue/approval-card";

const FILES = [
  "exports-2023-01.csv",
  "exports-2023-02.csv",
  "exports-2023-03.csv",
  "exports-2023-04.csv",
];

const RETAINED = FILES.slice(0, 2);

const FileGlyph = () =>
  h(
    "svg",
    {
      width: "13",
      height: "13",
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.3",
      "aria-hidden": "true",
    },
    [h("path", { d: "M4 1.8h5l3 3v10.4H4z" }), h("path", { d: "M9 1.8v3h3" })],
  );

export default defineComponent({
  name: "Example",
  setup() {
    const status = shallowRef<ApprovalStatus>("pending");
    const edited = shallowRef(false);

    return () => {
      const shown = edited.value ? RETAINED : FILES;
      const details: ApprovalDetail[] = [
        { label: "Path", value: "/reports/2023" },
        { label: "Files", value: edited.value ? "2 of 12 kept" : "12 files" },
      ];
      return h(ApprovalCard, {
        title: "Delete 12 files",
        description: "Old exports in /reports/2023",
        risk: "high",
        status: status.value,
        actions: "card",
        details,
        onApprove: () => {
          status.value = "approved";
        },
        onDeny: () => {
          status.value = "denied";
        },
        onEdit: () => {
          edited.value = true;
        },
        preview: h("div", { style: { display: "grid", gap: "4px" } }, [
          ...shown.map((file) =>
            h(
              "span",
              {
                key: file,
                style: { display: "inline-flex", alignItems: "center", gap: "6px" },
              },
              [h(FileGlyph), file],
            ),
          ),
          edited.value
            ? null
            : h("span", { style: { display: "inline-flex", alignItems: "center", gap: "6px" } }, [
                h(FileGlyph),
                "+8 more",
              ]),
        ]),
      });
    };
  },
});
