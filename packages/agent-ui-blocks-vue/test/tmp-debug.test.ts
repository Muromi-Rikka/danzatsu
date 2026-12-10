import { it } from "vitest";
import { createApp, h, nextTick } from "vue";

it("debug", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () => h("div", { class: "x", style: { left: 218, top: 0, width: 204, height: 340 } }),
  });
  app.mount(host);
  await nextTick();
  console.log("STYLE", document.querySelector(".x")?.getAttribute("style"));
});
