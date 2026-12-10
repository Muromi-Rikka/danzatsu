import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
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

const tiles = () => screen.getAllByRole("img");

async function draw(props: Record<string, unknown>) {
  const view = render(RepoMap, { props });
  await nextTick();
  return view;
}

describe("RepoMap", () => {
  it("renders one tile per file with its measurements", async () => {
    await draw({ files, agents, title: "acme/web" });
    expect(screen.getByRole("region", { name: "acme/web" })).toBeInTheDocument();
    expect(tiles()).toHaveLength(3);
    expect(screen.getByRole("img", { name: /src\/lib\/auth\.ts, 420 lines/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /README\.md, 60 lines/ })).toBeInTheDocument();
  });

  it("marks files being edited, changed, read and in conflict", async () => {
    await draw({ files, agents });
    const auth = screen.getByRole("img", { name: /src\/lib\/auth\.ts/ });
    expect(auth).toHaveAttribute("data-state", "conflict");
    const app = screen.getByRole("img", { name: /src\/app\.tsx/ });
    expect(app).toHaveAttribute("data-state", "changed");
    expect(app).toHaveAttribute("data-read");
    expect(app.querySelector(".ui-rpmc__fill")).not.toBeNull();
    expect(app.querySelector(".ui-rpmc__sheen")).toBeNull();
    expect(screen.getByText("1 conflict")).toBeInTheDocument();
    expect(auth.querySelector(".ui-rpmc__lines")?.textContent).toBe("Conflict");
  });

  it("shows the editing sheen on the file an agent writes", async () => {
    await draw({
      files: [{ path: "src/one.ts", lines: 90 }],
      agents: [{ id: "ada", name: "Ada", file: "src/one.ts" }],
    });
    const tile = tiles()[0]!;
    expect(tile).toHaveAttribute("data-state", "editing");
    expect(tile.querySelector(".ui-rpmc__sheen")).not.toBeNull();
    expect(tile.querySelector(".ui-rpmc__fill")).not.toBeNull();
  });

  it("shows inline deltas for a changed file", async () => {
    await draw({
      files: [{ path: "src/app.tsx", lines: 120, edits: [{ agent: "ada", added: 4, removed: 2 }] }],
      agents: [],
    });
    expect(screen.getByText("+4")).toBeInTheDocument();
    expect(screen.getByText("−2")).toBeInTheDocument();
  });

  it("dims files an agent has not touched when the agent is selected", async () => {
    const user = userEvent.setup();
    await draw({ files, agents });
    const ada = screen.getByRole("button", { name: /Ada/ });
    await user.click(ada);
    expect(ada).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: /src\/app\.tsx/ })).not.toHaveAttribute("data-dim");
    expect(screen.getByRole("img", { name: /README\.md/ })).toHaveAttribute("data-dim");
    await user.click(ada);
    expect(ada).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("img", { name: /README\.md/ })).not.toHaveAttribute("data-dim");
  });

  it("clears the selected agent with Escape", async () => {
    const user = userEvent.setup();
    await draw({ files, agents });
    await user.click(screen.getByRole("button", { name: /Ada/ }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Ada/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("walks the map with arrow keys and Home/End", async () => {
    const user = userEvent.setup();
    await draw({ files, agents });
    const first = tiles()[0]!;
    expect(first).toHaveAttribute("tabindex", "0");
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(tiles()[1]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(tiles()[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tiles()[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(tiles()[2]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tiles()[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(tiles()[2]).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(tiles()[1]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tiles()[0]).toHaveFocus();
  });

  it("shows the file tip on focus and hides it with Escape", async () => {
    await draw({ files, agents });
    const tile = tiles()[0]!;
    await fireEvent.focusIn(tile);
    await nextTick();
    expect(screen.getByText("src/lib/")).toBeInTheDocument();
    expect(document.querySelectorAll(".ui-rpmc__tip-who")).toHaveLength(2);
    expect(screen.getByText(/Two agents are editing this file at once/)).toBeInTheDocument();
    await fireEvent.keyDown(tile, { key: "Escape" });
    await nextTick();
    expect(screen.queryByText(/Two agents are editing this file at once/)).toBeNull();
  });

  it("renders an empty state without files", async () => {
    await draw({ files: [], agents: [] });
    expect(screen.getByText("No files yet")).toBeInTheDocument();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("groups files into folders at the requested depth", async () => {
    const { container } = await draw({ files, agents: [], depth: 1 });
    expect(container.querySelectorAll(".ui-rpmc__folder")).toHaveLength(2);
    const names = [...container.querySelectorAll(".ui-rpmc__folder-name")].map(
      (node) => node.textContent,
    );
    expect(names).toEqual(["src"]);
  });
});
