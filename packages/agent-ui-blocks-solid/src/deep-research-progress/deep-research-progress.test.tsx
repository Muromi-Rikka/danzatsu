import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import {
  DeepResearchProgress,
  type DeepResearchProgressProps,
  type ResearchSection,
  type ResearchSource,
} from ".";

const sources: ResearchSource[] = [
  {
    id: "s1",
    title: "EU AI Act timeline",
    domain: "europa.eu",
    status: "read",
    quote: "Rules land in waves.",
  },
  { id: "s2", title: "Model cards", domain: "arxiv.org", status: "reading" },
  { id: "s3", title: "Vendor notes", domain: "openai.com", status: "queued" },
];

const sections: ResearchSection[] = [
  { id: "r1", title: "What changed", status: "done", words: 320, cites: ["s1"] },
  { id: "r2", title: "Who it hits", status: "writing", summary: "Still gathering vendor rules." },
];

describe("DeepResearchProgress", () => {
  it("names the region, the clock and the counts", () => {
    render(() => (
      <DeepResearchProgress
        question="What changed in the AI Act"
        sources={sources}
        sections={sections}
        elapsed={75}
      />
    ));
    expect(
      screen.getByRole("region", { name: "Deep research: What changed in the AI Act" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1:15")).toBeInTheDocument();
    const stats = [...document.querySelectorAll(".ui-rshc__stat")].map((node) => node.textContent);
    expect(stats).toContain("Sources1 / 3");
    expect(stats).toContain("1/2sections");
  });

  it("names every source with its state and shows its card on hover", async () => {
    const user = userEvent.setup();
    render(() => <DeepResearchProgress question="Q" sources={sources} sections={sections} />);
    const list = screen.getByRole("listbox", { name: "Sources" });
    expect(
      screen.getByRole("option", { name: "EU AI Act timeline, europa.eu, read" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Model cards, arxiv.org, reading" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "EU AI Act timeline, europa.eu, read" }));
    flush();
    expect(list.querySelector(".ui-rshc__pop")).toHaveTextContent("Rules land in waves.");
    expect(list.querySelector(".ui-rshc__pop")).toHaveTextContent("What changed");
  });

  it("offers Dig deeper on unfinished sections and reports it", async () => {
    const onDeeper = vi.fn();
    const user = userEvent.setup();
    render(() => (
      <DeepResearchProgress
        question="Q"
        sources={sources}
        sections={sections}
        onDeeper={onDeeper}
      />
    ));
    expect(screen.queryByRole("button", { name: "Dig deeper into What changed" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Dig deeper into Who it hits" }));
    flush();
    expect(onDeeper).toHaveBeenCalledWith("r2");
  });

  it("writes the section summary and words", () => {
    const { container } = render(() => (
      <DeepResearchProgress question="Q" sources={sources} sections={sections} />
    ));
    const rows = [...container.querySelectorAll(".ui-rshc__sec")];
    expect(rows[0]?.querySelector(".ui-rshc__sec-sum")?.textContent).toBe("");
    expect(rows[0]?.querySelector(".ui-rshc__words")?.textContent).toBe("320 words");
    expect(rows[1]?.querySelector(".ui-rshc__sec-sum")?.textContent).toBe(
      "Still gathering vendor rules.",
    );
    expect(rows[1]?.getAttribute("data-status")).toBe("writing");
  });

  it("stops, then swaps Stop for Open report when done", async () => {
    const onStop = vi.fn();
    const onOpen = vi.fn();
    const user = userEvent.setup();
    const view = renderWithProps<DeepResearchProgressProps>(
      (props) => <DeepResearchProgress {...props()} />,
      {
        question: "Q",
        sources,
        sections,
        onStop,
      },
    );
    await user.click(screen.getByRole("button", { name: "Stop" }));
    flush();
    expect(onStop).toHaveBeenCalled();
    view.rerender({
      question: "Q",
      sources,
      sections,
      status: "done",
      onOpen,
    });
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open report" }));
    flush();
    expect(onOpen).toHaveBeenCalled();
  });

  it("announces the reading source politely", () => {
    const { container } = render(() => (
      <DeepResearchProgress question="Q" sources={sources} sections={sections} />
    ));
    expect(container.querySelector(".ui-rshc__sr")?.getAttribute("aria-live")).toBe("polite");
  });
});
