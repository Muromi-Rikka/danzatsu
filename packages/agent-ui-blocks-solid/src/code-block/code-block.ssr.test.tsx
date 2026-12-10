// @vitest-environment node
import { renderToString } from "@solidjs/web";
import { describe, expect, it } from "vitest";
import { CodeBlock } from "./code-block";

describe("CodeBlock SSR", () => {
  it("renders highlighted HTML without a DOM", () => {
    const html = renderToString(() => (
      <CodeBlock code={"const a = 1;\n"} language="ts" showLineNumbers highlightLines={[1]} />
    ));

    expect(html).toContain("ui-cb__html");
    expect(html).toContain("--shiki-dark");
    expect(html).toContain("shiki");
  });
});
