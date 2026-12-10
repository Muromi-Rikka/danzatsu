import { defineComponent, h } from "vue";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-vue/progress";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "22px", width: "100%", maxWidth: "420px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
            h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Indexing documents"),
            h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "42%"),
          ]),
          h(
            Progress,
            { value: 42, max: 100, "aria-label": "Indexing documents" },
            {
              default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
            h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Uploading fixtures"),
            h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "100%"),
          ]),
          h(
            Progress,
            { value: 100, max: 100, "aria-label": "Uploading fixtures" },
            {
              default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
            h(
              "span",
              { style: { fontSize: "14px", fontWeight: 600 } },
              "Waiting for the first byte",
            ),
            h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "calculating"),
          ]),
          h(
            Progress,
            { "aria-label": "Waiting for the first byte" },
            {
              default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
            },
          ),
        ]),
      ]);
  },
});
