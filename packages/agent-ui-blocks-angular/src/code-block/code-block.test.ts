import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { highlightCode } from "../lib/highlight";
import { CodeBlock } from "./code-block";

const CODE = `export const reviewer = defineAgent({
  name: "Code reviewer",
  model: "claude-opus",
});
`;

describe("CodeBlock", () => {
  it("renders the filename, the language label and highlighted markup", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", CODE);
    fixture.componentRef.setInput("language", "ts");
    fixture.componentRef.setInput("filename", "agents/reviewer.ts");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("figcaption")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-cb__file").textContent.trim()).toBe(
      "agents/reviewer.ts",
    );
    expect(fixture.nativeElement.querySelector(".shiki")).not.toBeNull();
  });

  it("copies the original code and reports it", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const fixture = TestBed.createComponent(CodeBlock);
    const onCopy = vi.fn();
    fixture.componentRef.setInput("code", CODE);
    fixture.componentRef.setInput("language", "ts");
    fixture.componentInstance.onCopy.subscribe(onCopy);
    fixture.detectChanges();
    const copy = fixture.nativeElement.querySelector("button");
    await user.click(copy);
    expect(writeText).toHaveBeenCalledWith(CODE);
    expect(onCopy).toHaveBeenCalledWith(CODE);
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(fixture.nativeElement.querySelector(".ui-cb__status").textContent).toContain("Copied");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("falls back to plain text for an unknown language", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", "a < b\n");
    fixture.componentRef.setInput("language", "klingon");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".shiki")).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("a < b");
  });

  it("hides the header when there is nothing to put in it", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", CODE);
    fixture.componentRef.setInput("copyable", false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("figcaption")).toBeNull();
    fixture.componentRef.setInput("filename", "agents/reviewer.ts");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-cb__file").getAttribute("title")).toBe(
      "agents/reviewer.ts",
    );
  });

  it("highlights the code and marks a line", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", "const a = 1;\nconst b = 2;\n");
    fixture.componentRef.setInput("language", "ts");
    fixture.componentRef.setInput("showLineNumbers", true);
    fixture.componentRef.setInput("highlightLines", [2]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector(".ui-cb__html")).not.toBeNull();
    const lines = host.querySelectorAll(".line");
    expect(lines).toHaveLength(2);
    expect(host.querySelector(".shiki")).not.toBeNull();
    expect(host.querySelectorAll(".ui-cb__ln")).toHaveLength(2);
    expect(lines[1]?.classList.contains("ui-cb__hl")).toBe(true);
    expect(lines[0]?.classList.contains("ui-cb__hl")).toBe(false);
  });

  it("renders highlighted HTML without a DOM", () => {
    const html = highlightCode({
      code: "const a = 1;\n",
      language: "ts",
      showLineNumbers: true,
      highlightLines: [1],
    });
    expect(html).toContain("shiki");
    expect(html).toContain("--shiki-dark");
    expect(html).toContain("ui-cb__ln");
  });

  it("outputs both themes as CSS variables without an inline color", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", CODE);
    fixture.componentRef.setInput("language", "ts");
    fixture.detectChanges();
    const pre = fixture.nativeElement.querySelector(".shiki");
    expect(pre.innerHTML).toContain("--shiki-dark");
    expect(pre.getAttribute("style") ?? "").not.toContain("color:");
  });

  it("renders highlighted HTML with both themes", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", "const a = 1;\n");
    fixture.componentRef.setInput("language", "ts");
    fixture.componentRef.setInput("showLineNumbers", true);
    fixture.componentRef.setInput("highlightLines", [1]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-cb__html")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-cb__html").innerHTML).toContain("--shiki-dark");
  });

  it("applies maxHeight as px for numbers and as given for strings", () => {
    const fixture = TestBed.createComponent(CodeBlock);
    fixture.componentRef.setInput("code", CODE);
    fixture.componentRef.setInput("maxHeight", 220);
    fixture.detectChanges();
    const scroll = fixture.nativeElement.querySelector(".ui-cb__scroll");
    expect(scroll.style.maxHeight).toBe("220px");
    fixture.componentRef.setInput("maxHeight", "40vh");
    fixture.detectChanges();
    expect(scroll.style.maxHeight).toBe("40vh");
  });
});
