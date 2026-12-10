import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { CodeBlock } from "./code-block";

const CODE = "const a = 1;\nconst b = 2;\n";

describe("CodeBlock", () => {
  it("highlights the code and marks a line", () => {
    render(CodeBlock, {
      props: { code: CODE, language: "ts", showLineNumbers: true, highlightLines: [2] },
    });

    const lines = document.querySelectorAll(".line");
    expect(lines).toHaveLength(2);
    expect(document.querySelector(".shiki")).not.toBeNull();
    expect(document.querySelectorAll(".ui-cb__ln")).toHaveLength(2);
    expect(lines[1]?.classList.contains("ui-cb__hl")).toBe(true);
    expect(lines[0]?.classList.contains("ui-cb__hl")).toBe(false);
  });

  it("copies the original code and reports it", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const onCopy = vi.fn();

    render(CodeBlock, { props: { code: CODE, language: "ts", onCopy } });
    const copy = screen.getByRole("button", { name: "Copy code" });
    await user.click(copy);
    await nextTick();

    expect(writeText).toHaveBeenCalledWith(CODE);
    expect(onCopy).toHaveBeenCalledWith(CODE);
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");

    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("falls back to plain text for an unknown language", () => {
    render(CodeBlock, { props: { code: "a < b\n", language: "klingon" } });

    expect(document.querySelector(".shiki")).not.toBeNull();
    expect(screen.getByText("a < b")).toBeInTheDocument();
  });

  it("hides the header when there is nothing to put in it", async () => {
    const mounted = render(CodeBlock, { props: { code: CODE, copyable: false } });
    expect(document.querySelector("figcaption")).toBeNull();

    await mounted.rerender({ code: CODE, copyable: false, filename: "agents/reviewer.ts" });
    expect(screen.getByText("agents/reviewer.ts")).toHaveAttribute("title", "agents/reviewer.ts");
  });

  it("outputs both themes as CSS variables without an inline color", () => {
    render(CodeBlock, { props: { code: CODE, language: "ts" } });

    const pre = document.querySelector(".shiki");
    expect(pre?.innerHTML).toContain("--shiki-dark");
    expect(pre?.getAttribute("style") ?? "").not.toContain("color:");
  });

  it("applies maxHeight as px for numbers and as given for strings", async () => {
    const mounted = render(CodeBlock, { props: { code: CODE, maxHeight: 220 } });
    const scroll = document.querySelector<HTMLElement>(".ui-cb__scroll");
    expect(scroll?.style.maxHeight).toBe("220px");

    await mounted.rerender({ code: CODE, maxHeight: "40vh" });
    expect(document.querySelector<HTMLElement>(".ui-cb__scroll")?.style.maxHeight).toBe("40vh");
  });
});
