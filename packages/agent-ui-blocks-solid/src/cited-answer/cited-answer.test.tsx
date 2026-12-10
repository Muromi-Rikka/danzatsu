import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { CitedAnswer, type CitedAnswerProps, type CitedSegment, type CitedSource } from ".";

const sources: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed, cutting time to first token by up to 80%.",
    highlight: ["80%"],
  },
  {
    id: "prompts",
    site: "Latency Notes",
    title: "Designing cache-friendly prompts",
  },
];

const segments: CitedSegment[] = [
  {
    text: "The biggest win is prompt caching: providers reuse the processed start of your prompt.",
    cite: ["caching"],
  },
  { text: " It only works while that start stays identical.", cite: ["prompts", "caching"] },
  {
    text: "For repeated questions, add a semantic cache in front of the model.",
    cite: ["prompts"],
    paragraph: true,
  },
  { text: " Stream the rest so people see the first words early." },
];

function mount(overrides: Partial<CitedAnswerProps> = {}) {
  const result = render(() => (
    <CitedAnswer segments={segments} sources={sources} pagesRead={12} {...overrides} />
  ));
  flush();
  return result;
}

const chip = (id: string): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>(`.ui-cac__chip[data-source="${id}"]`)!;

it("renders the answer with inline markers, paragraphs and the head meta", () => {
  mount();
  expect(screen.getByRole("group", { name: "Answer with sources" })).toBeDefined();
  expect(document.querySelectorAll(".ui-cac__marker").length).toBe(4);
  expect(screen.getByText("2 sources")).toBeDefined();
  expect(screen.getByText("12 pages read")).toBeDefined();
  const caption = document.querySelector(".ui-cac__caption");
  expect(caption?.textContent).toContain("3 of 4 sentences backed by a source");
  expect(screen.getByText(/The biggest win is prompt caching/)).toBeDefined();
});

it("marks the quoted phrase inside the preview", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(chip("caching"));
  flush();
  const mark = screen.getByText("80%");
  expect(mark.tagName).toBe("MARK");
  expect(screen.getByText("tokenwise.dev")).toBeDefined();
  expect(screen.getByText("Sep 18, 2026")).toBeDefined();
  expect(chip("caching").getAttribute("aria-expanded")).toBe("true");
});

it("lights the cited sentences while the preview is open", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(chip("caching"));
  flush();
  expect(document.querySelectorAll(".ui-cac__seg[data-hl]").length).toBe(2);
});

it("closes the preview with Escape and refocuses the chip", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(chip("caching"));
  flush();
  await user.keyboard("{Escape}");
  flush();
  expect(chip("caching").getAttribute("aria-expanded")).toBe("false");
  expect(chip("caching")).toHaveFocus();
});

it("reports the copied quote", async () => {
  const user = userEvent.setup();
  mount({ defaultOpen: "caching" });
  await user.click(screen.getByLabelText("Copy quote"));
  flush();
  expect(
    screen.getByText("Quote copied", { selector: ".ui-cac__swap-item:not([data-out])" }),
  ).toBeDefined();
});

it("opens the source through onOpenSource instead of navigating", async () => {
  const user = userEvent.setup();
  const onOpenSource = vi.fn();
  mount({ defaultOpen: "caching", onOpenSource });
  await user.click(screen.getByRole("link", { name: /Open source/ }));
  flush();
  expect(onOpenSource).toHaveBeenCalledWith(sources[0]);
});

it("keeps the preview content while it folds away", async () => {
  const user = userEvent.setup();
  mount({ defaultOpen: "caching" });
  expect(screen.getByText("Prompt caching, explained")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Close source" }));
  flush();
  expect(screen.getByText("Prompt caching, explained")).toBeDefined();
});

it("skips blank highlight phrases instead of marking every gap", () => {
  mount({
    sources: [{ ...sources[0]!, highlight: ["", "  ", "80%"] }, sources[1]!],
    defaultOpen: "caching",
  });
  const quote = document.querySelector(".ui-cac__quote") as HTMLElement;
  const marks = [...quote.querySelectorAll("mark")];
  expect(marks.map((mark) => mark.textContent)).toEqual(["80%"]);
  expect(quote.textContent).toBe(sources[0]!.quote);
});

it("remakes the caption item and crossfades back to its resting count", () => {
  mount();
  const caption = document.querySelector(".ui-cac__caption") as HTMLElement;
  const item = (): Element | null => caption.querySelector(".ui-cac__swap-item:not([data-out])");
  const before = item();
  chip("caching").dispatchEvent(
    new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
  );
  flush();
  (document.querySelector(".ui-cac__chips") as HTMLElement).dispatchEvent(
    new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }),
  );
  flush();
  const out = caption.querySelector(".ui-cac__swap-item[data-out]");
  expect(out?.textContent).toContain("Tokenwise");
  expect(item()?.textContent).toContain("3 of 4 sentences backed by a source");
  expect(item()).not.toBe(before);
});

it("lights the first marker and chip on the storyboard's pointerover, and clears on pointerout", () => {
  mount();
  const marker = document.querySelector(".ui-cac__marker[data-source='caching']") as HTMLElement;
  const root = document.querySelector(".ui-cac") as HTMLElement;
  marker.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  flush();
  expect(root.getAttribute("data-hot")).toBe("mark");
  expect(marker.getAttribute("data-lit")).toBe("");
  expect(chip("caching").getAttribute("data-lit")).toBe("");
  expect(chip("caching").getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelectorAll(".ui-cac__seg[data-hl]").length).toBe(1);
  marker.dispatchEvent(
    new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: marker }),
  );
  flush();
  expect(root.getAttribute("data-hot")).toBe("mark");
  marker.dispatchEvent(
    new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: root }),
  );
  flush();
  expect(root.hasAttribute("data-hot")).toBe(false);
  expect(marker.hasAttribute("data-lit")).toBe(false);
});

it("falls back to initials when a favicon fails, like React's capture handler", () => {
  const icon = document.createElement("img");
  icon.src = "/missing-favicon.png";
  mount({ sources: [{ ...sources[0]!, icon }, sources[1]!], defaultOpen: "caching" });
  const glyphs = document.querySelectorAll(".ui-cac__glyph");
  const image = glyphs[0]!.querySelector("img") as HTMLImageElement;
  image.dispatchEvent(new Event("error"));
  flush();
  expect(document.querySelector(".ui-cac__glyph")?.querySelector("img")).toBeNull();
  expect(document.querySelectorAll(".ui-cac__glyph")[0]?.textContent).toBe("T");
});

it("skips the outgoing caption under reduced motion", () => {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  try {
    mount();
    const caption = document.querySelector(".ui-cac__caption") as HTMLElement;
    chip("caching").dispatchEvent(
      new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
    );
    flush();
    expect(caption.querySelector(".ui-cac__swap-item[data-out]")).toBeNull();
    expect(caption.querySelector(".ui-cac__swap-item:not([data-out])")?.textContent).toContain(
      "Tokenwise",
    );
  } finally {
    window.matchMedia = original;
  }
});
