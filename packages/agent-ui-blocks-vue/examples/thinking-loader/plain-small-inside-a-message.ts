import { defineComponent, h, onMounted, onUnmounted, shallowRef } from "vue";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-vue/thinking-loader";

export default defineComponent({
  name: "Example",
  setup() {
    const done = shallowRef(false);
    let timer: number | undefined;

    onMounted(() => {
      timer = window.setInterval(() => {
        done.value = !done.value;
      }, 2400);
    });

    onUnmounted(() => {
      clearInterval(timer);
    });

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "360px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("p", { style: { display: "block" } }, "Quill"),
          h(ThinkingLoader, {
            variant: "plain",
            size: "sm",
            phases: ["Thinking"],
            doneLabel: "Done",
            done: done.value,
          }),
          h(
            "p",
            null,
            done.value ? "The message is ready to read." : "Work in progress inside the message.",
          ),
        ]),
      ]);
  },
});
