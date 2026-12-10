import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { CodeBlock, type CodeBlockProps } from "./code-block";
import { renderWithProps } from "../test-utils";

const CODE = "const a = 1;\nconst b = 2;\n";

describe("CodeBlock", () => {
  it("highlights the code and marks a line", () => {
    render(() => <CodeBlock code={CODE} language="ts" showLineNumbers highlightLines={[2]} />);
    flush();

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

    render(() => <CodeBlock code={CODE} language="ts" onCopy={onCopy} />);
    flush();
    const copy = screen.getByRole("button", { name: "Copy code" });
    await user.click(copy);
    flush();

    expect(writeText).toHaveBeenCalledWith(CODE);
    expect(onCopy).toHaveBeenCalledWith(CODE);
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");

    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("falls back to plain text for an unknown language", () => {
    render(() => <CodeBlock code={"a < b\n"} language="klingon" />);
    flush();

    expect(document.querySelector(".shiki")).not.toBeNull();
    expect(screen.getByText("a < b")).toBeInTheDocument();
  });

  it("hides the header when there is nothing to put in it", () => {
    const view = renderWithProps<CodeBlockProps>((props) => <CodeBlock {...props()} />, {
      code: CODE,
      copyable: false,
    });
    flush();
    expect(document.querySelector("figcaption")).toBeNull();

    view.rerender({ code: CODE, copyable: false, filename: "agents/reviewer.ts" });
    expect(screen.getByText("agents/reviewer.ts")).toHaveAttribute("title", "agents/reviewer.ts");
  });

  it("outputs both themes as CSS variables without an inline color", () => {
    render(() => <CodeBlock code={CODE} language="ts" />);
    flush();

    const pre = document.querySelector(".shiki");
    expect(pre?.innerHTML).toContain("--shiki-dark");
    expect(pre?.getAttribute("style") ?? "").not.toContain("color:");
  });

  it("applies maxHeight as px for numbers and as given for strings", () => {
    const view = renderWithProps<CodeBlockProps>((props) => <CodeBlock {...props()} />, {
      code: CODE,
      maxHeight: 220,
    });
    flush();
    const scroll = document.querySelector<HTMLElement>(".ui-cb__scroll");
    expect(scroll?.style.maxHeight).toBe("220px");

    view.rerender({ code: CODE, maxHeight: "40vh" });
    expect(document.querySelector<HTMLElement>(".ui-cb__scroll")?.style.maxHeight).toBe("40vh");
  });
});
