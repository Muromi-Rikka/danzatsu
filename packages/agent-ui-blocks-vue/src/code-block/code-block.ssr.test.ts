import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { describe, expect, it } from "vitest";
import { CodeBlock } from "./code-block";

describe("CodeBlock SSR", () => {
  it("renders highlighted HTML without a DOM", async () => {
    const app = createSSRApp(CodeBlock, {
      code: "const a = 1;\n",
      language: "ts",
      showLineNumbers: true,
      highlightLines: [1],
    });
    const html = await renderToString(app);

    expect(html).toContain("ui-cb__html");
    expect(html).toContain("--shiki-dark");
    expect(html).toContain("shiki");
  });
});
