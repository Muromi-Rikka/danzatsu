import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PromptLibrary, type PromptTemplate } from "./prompt-library";

const templates: PromptTemplate[] = [
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
      topic: { description: "What the open questions are about" },
    },
  },
  {
    id: "release",
    title: "Write release notes",
    category: "Product",
    body: "Write release notes for {product} {version} for {audience}.",
    variables: {
      product: { description: "Name of the product" },
      version: { description: "Version number" },
      audience: { description: "Who reads the notes" },
    },
  },
];

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(PromptLibrary);
  fixture.componentRef.setInput("templates", templates);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

const query = <T extends Element>(fixture: ReturnType<typeof mount>, selector: string): T =>
  fixture.nativeElement.querySelector(selector) as T;

const byText = (fixture: ReturnType<typeof mount>, needle: string): HTMLElement | undefined =>
  [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
    button.textContent?.includes(needle),
  ) as HTMLElement | undefined;

describe("PromptLibrary", () => {
  it("renders the template list with categories and the editor panel", () => {
    const fixture = mount();
    expect(query(fixture, "[role='group']").getAttribute("aria-labelledby")).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll("[role='option']").length).toBe(2);
    expect(query(fixture, "[role='option'][aria-selected='true']").textContent).toContain(
      "Summarize a meeting",
    );
    expect(fixture.nativeElement.textContent).toContain("1 of 3 filled");
    expect(query<HTMLInputElement>(fixture, "input[placeholder='audience']")).not.toBeNull();
  });

  it("shows the composed token count on the first paint, not a tween from zero", () => {
    const fixture = mount();

    expect(query(fixture, ".ui-plic__caption").textContent).toContain("~32 tokens");
  });

  it("recreates the editor panel and crossfades the caption on a swap", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const panel = query(fixture, ".ui-plic__main .ui-plic__panel:not([data-out])");
    const caption = query(fixture, ".ui-plic__swap-item:not([data-out])");
    const release = [...fixture.nativeElement.querySelectorAll("[role='option']")].find((option) =>
      option.textContent?.includes("Write release notes"),
    ) as HTMLElement;

    await user.click(release);
    fixture.detectChanges();

    const next = query(fixture, ".ui-plic__main .ui-plic__panel:not([data-out])");
    expect(next).not.toBe(panel);
    expect(fixture.nativeElement.contains(panel)).toBe(false);
    const outgoing = query(fixture, ".ui-plic__main .ui-plic__panel[data-out]");
    expect(outgoing.textContent).toContain("Summarize a meeting");

    await user.click(query<HTMLButtonElement>(fixture, "[aria-label='Copy prompt']"));
    fixture.detectChanges();

    const nextCaption = query(fixture, ".ui-plic__swap-item:not([data-out])");
    expect(nextCaption).not.toBe(caption);
    expect(nextCaption.textContent).toContain("Copied to clipboard");
    expect(query(fixture, ".ui-plic__swap-item[data-out]").textContent).toContain("tokens");
  });

  it("pre-fills defaults and shows the preview with holes", () => {
    const fixture = mount();
    expect(
      query<HTMLInputElement>(fixture, "input[aria-label='length – How long it may be']").value,
    ).toBe("150 words");
    const preview = query(fixture, "[role='region']");
    expect(preview.textContent).toContain("{audience}");
    expect(preview.textContent).toContain("150 words");
  });

  it("fills tokens and enables Use once every variable is set", async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onUse.subscribe(onUse);
    const use = query<HTMLButtonElement>(fixture, "[title='Use prompt']");
    expect(use.getAttribute("aria-disabled")).toBe("true");
    await user.type(
      query<HTMLInputElement>(fixture, "input[placeholder='audience']"),
      "the design team",
    );
    await user.type(
      query<HTMLInputElement>(fixture, "input[placeholder='topic']"),
      "the onboarding flow",
    );
    fixture.detectChanges();
    expect(use.getAttribute("aria-disabled")).toBe("false");
    await user.click(use);
    expect(onUse).toHaveBeenCalledTimes(1);
    expect(onUse.mock.calls[0]![0].prompt).toContain("for the design team");
    expect(onUse.mock.calls[0]![0].prompt).not.toContain("{audience}");
    expect(onUse.mock.calls[0]![0].prompt).toContain("150 words");
  });

  it("keeps overrides per template when switching", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.type(query<HTMLInputElement>(fixture, "input[placeholder='audience']"), "the board");
    const release = [...fixture.nativeElement.querySelectorAll("[role='option']")].find((option) =>
      option.textContent?.includes("Write release notes"),
    ) as HTMLElement;
    await user.click(release);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("0 of 3 filled");
    const meeting = [...fixture.nativeElement.querySelectorAll("[role='option']")].find((option) =>
      option.textContent?.includes("Summarize a meeting"),
    ) as HTMLElement;
    await user.click(meeting);
    fixture.detectChanges();
    expect(
      query<HTMLInputElement>(fixture, "input[aria-label='audience – Who reads the summary']")
        .value,
    ).toBe("the board");
  });

  it("filters the list by search and clears on Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const field = query<HTMLInputElement>(fixture, "input[aria-label='Search templates']");
    await user.type(field, "release");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll("[role='option']").length).toBe(1);
    await user.type(field, "{Escape}");
    fixture.detectChanges();
    expect(field.value).toBe("");
    expect(fixture.nativeElement.querySelectorAll("[role='option']").length).toBe(2);
  });

  it("copies the composed prompt", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const onCopy = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onCopy.subscribe(onCopy);
    await user.click(query<HTMLButtonElement>(fixture, "[aria-label='Copy prompt']"));
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(onCopy.mock.calls[0]![0]).toContain("{audience}");
    expect(fixture.nativeElement.textContent).toContain("Copied to clipboard");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("moves through the listbox with the keyboard", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const list = query<HTMLElement>(fixture, "[role='listbox']");
    list.focus();
    await user.keyboard("{ArrowDown}");
    fixture.detectChanges();
    const release = [...fixture.nativeElement.querySelectorAll("[role='option']")].find((option) =>
      option.textContent?.includes("Write release notes"),
    ) as HTMLElement;
    expect(release.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Home}");
    fixture.detectChanges();
    const meeting = [...fixture.nativeElement.querySelectorAll("[role='option']")].find((option) =>
      option.textContent?.includes("Summarize a meeting"),
    ) as HTMLElement;
    expect(meeting.getAttribute("aria-selected")).toBe("true");
  });

  it("sizes the moving highlight in pixels to the selected row", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const options = [...fixture.nativeElement.querySelectorAll<HTMLElement>(".ui-plic__option")];
    options.forEach((option, at) => {
      Object.defineProperty(option, "offsetTop", { configurable: true, value: at * 34 });
      Object.defineProperty(option, "offsetHeight", { configurable: true, value: 32 });
    });
    await user.click(options[1]!);
    fixture.detectChanges();
    const glide = query<HTMLElement>(fixture, ".ui-plic__glide");
    expect(glide.style.height).toBe("32px");
    expect(glide.style.transform).toBe("translateY(34px)");
  });
});
