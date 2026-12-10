import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RepoMap, type RepoAgent, type RepoFile } from "./repo-map";

const agents: RepoAgent[] = [
  { id: "ada", name: "Ada", file: "src/lib/auth.ts", action: "edit" },
  { id: "ben", name: "Ben", file: "src/lib/auth.ts", action: "edit" },
  { id: "cy", name: "Cy", file: "src/app.tsx", action: "read" },
];

const files: RepoFile[] = [
  { path: "src/lib/auth.ts", lines: 420 },
  { path: "src/app.tsx", lines: 120, edits: [{ agent: "ada", added: 4, removed: 2 }] },
  { path: "README.md", lines: 60 },
];

beforeEach(() => {
  TestBed.resetTestingModule();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 720,
    bottom: 340,
    width: 720,
    height: 340,
    toJSON: () => ({}),
  });
});

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<RepoMap> {
  const fixture = TestBed.createComponent(RepoMap);
  fixture.componentRef.setInput("files", files);
  fixture.componentRef.setInput("agents", agents);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<RepoMap>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function tiles(fixture: ComponentFixture<RepoMap>): HTMLElement[] {
  return [...root(fixture).querySelectorAll<HTMLElement>('[role="img"]')];
}

function agentButton(fixture: ComponentFixture<RepoMap>, name: string): HTMLButtonElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLButtonElement>("button")].find((button) =>
      button.textContent?.includes(name),
    ) ?? null
  );
}

describe("RepoMap", () => {
  it("renders one tile per file with its measurements", () => {
    const fixture = mount({ title: "acme/web" });
    expect(root(fixture).querySelector("section")).toHaveAttribute(
      "aria-labelledby",
      root(fixture).querySelector(".ui-rpmc__title")!.id,
    );
    expect(root(fixture).querySelector(".ui-rpmc__title")?.textContent?.trim()).toBe("acme/web");
    expect(tiles(fixture)).toHaveLength(3);
    expect(
      root(fixture).querySelector('[role="img"][aria-label*="src/lib/auth.ts, 420 lines"]'),
    ).not.toBeNull();
    expect(
      root(fixture).querySelector('[role="img"][aria-label*="README.md, 60 lines"]'),
    ).not.toBeNull();
  });

  it("marks files being edited, changed, read and in conflict", () => {
    const fixture = mount();
    const auth = root(fixture).querySelector<HTMLElement>(
      '[role="img"][aria-label*="src/lib/auth.ts"]',
    )!;
    expect(auth).toHaveAttribute("data-state", "conflict");
    const app = root(fixture).querySelector<HTMLElement>(
      '[role="img"][aria-label*="src/app.tsx"]',
    )!;
    expect(app).toHaveAttribute("data-state", "changed");
    expect(app).toHaveAttribute("data-read");
    expect(app.querySelector(".ui-rpmc__fill")).not.toBeNull();
    expect(app.querySelector(".ui-rpmc__sheen")).toBeNull();
    expect(root(fixture).textContent).toContain("1 conflict");
    expect((auth.querySelector(".ui-rpmc__lines")?.textContent ?? "").trim()).toBe("Conflict");
  });

  it("shows the editing sheen on the file an agent writes", () => {
    const fixture = mount({
      files: [{ path: "src/one.ts", lines: 90 }],
      agents: [{ id: "ada", name: "Ada", file: "src/one.ts" }],
    });
    const tile = tiles(fixture)[0]!;
    expect(tile).toHaveAttribute("data-state", "editing");
    expect(tile.querySelector(".ui-rpmc__sheen")).not.toBeNull();
    expect(tile.querySelector(".ui-rpmc__fill")).not.toBeNull();
  });

  it("shows inline deltas for a changed file", () => {
    const fixture = mount({
      files: [{ path: "src/app.tsx", lines: 120, edits: [{ agent: "ada", added: 4, removed: 2 }] }],
      agents: [],
    });
    expect(root(fixture).textContent).toContain("+4");
    expect(root(fixture).textContent).toContain("−2");
  });

  it("dims files an agent has not touched when the agent is selected", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const ada = agentButton(fixture, "Ada")!;
    await user.click(ada);
    fixture.detectChanges();
    expect(ada).toHaveAttribute("aria-pressed", "true");
    expect(
      root(fixture).querySelector('[role="img"][aria-label*="src/app.tsx"]'),
    ).not.toHaveAttribute("data-dim");
    expect(root(fixture).querySelector('[role="img"][aria-label*="README.md"]')).toHaveAttribute(
      "data-dim",
    );
    await user.click(ada);
    fixture.detectChanges();
    expect(ada).toHaveAttribute("aria-pressed", "false");
    expect(
      root(fixture).querySelector('[role="img"][aria-label*="README.md"]'),
    ).not.toHaveAttribute("data-dim");
  });

  it("clears the selected agent with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const ada = agentButton(fixture, "Ada")!;
    await user.click(ada);
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(agentButton(fixture, "Ada")).toHaveAttribute("aria-pressed", "false");
  });

  it("walks the map with arrow keys and Home/End", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const list = tiles(fixture);
    expect(list[0]).toHaveAttribute("tabindex", "0");
    list[0]!.focus();
    fixture.detectChanges();
    await user.keyboard("{ArrowRight}");
    expect(tiles(fixture)[1]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(tiles(fixture)[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tiles(fixture)[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(tiles(fixture)[2]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tiles(fixture)[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(tiles(fixture)[2]).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(tiles(fixture)[1]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tiles(fixture)[0]).toHaveFocus();
  });

  it("shows the file tip on focus and hides it with Escape", () => {
    const fixture = mount();
    const tile = tiles(fixture)[0]!;
    tile.focus();
    fixture.detectChanges();
    expect(root(fixture).textContent).toContain("src/lib/");
    expect(root(fixture).querySelectorAll(".ui-rpmc__tip-who")).toHaveLength(2);
    expect(root(fixture).textContent).toContain("Two agents are editing this file at once");
    tile.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    fixture.detectChanges();
    expect(root(fixture).textContent).not.toContain("Two agents are editing this file at once");
  });

  it("renders an empty state without files", () => {
    const fixture = mount({ files: [], agents: [] });
    expect(root(fixture).textContent).toContain("No files yet");
    expect(root(fixture).querySelectorAll('[role="img"]')).toHaveLength(0);
  });

  it("groups files into folders at the requested depth", () => {
    const fixture = mount({ agents: [], depth: 1 });
    expect(root(fixture).querySelectorAll(".ui-rpmc__folder")).toHaveLength(2);
    const names = [...root(fixture).querySelectorAll(".ui-rpmc__folder-name")].map((node) =>
      node.textContent?.trim(),
    );
    expect(names).toEqual(["src"]);
  });
});
