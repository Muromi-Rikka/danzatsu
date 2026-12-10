import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { renderWithProps } from "../test-utils";
import { ConflictRadar, type WatchAgent, type WatchFile } from ".";

const agents: WatchAgent[] = [
  { id: "mara", name: "Mara", model: "Opus 5.5 · fix/cart", status: "running" },
  { id: "ivo", name: "Ivo", model: "Grok 5 · feat/tax", status: "done" },
];

const files: WatchFile[] = [
  {
    path: "src/cart.ts",
    edits: [
      { agentId: "mara", lines: [10, 24], summary: "Reuse the total helper", active: true },
      { agentId: "ivo", lines: [18, 30], summary: "Inline the tax call" },
    ],
  },
  { path: "src/nav.ts", edits: [{ agentId: "ivo", lines: [2, 8] }] },
  { path: "package.json", edits: [] },
];

const idle = agents.map((agent) => Object.assign({}, agent, { status: "done" as const }));

function must<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Expected the element to exist");
  return value;
}

function draw(extra: Partial<Parameters<typeof ConflictRadar>[0]> = {}) {
  return renderWithProps(
    (props) => <ConflictRadar agents={agents} files={files} {...props()} />,
    extra,
  );
}

describe("ConflictRadar", () => {
  it("puts the open conflict before the running agents in the merge", () => {
    draw();
    expect(screen.getByRole("table", { name: "Files by agent" })).toBeInTheDocument();
    const merge = screen.getByRole("button", { name: "1 conflict to settle" });
    expect(merge).toBeDisabled();
    expect(merge).not.toHaveAttribute("data-ready");
    expect(screen.queryByText("1 conflict to settle", { selector: ".ui-crc__calm" })).toBeNull();
  });

  it("watches the agents while nothing overlaps", () => {
    draw({ files: files.map((file) => ({ path: file.path, edits: [] })) });
    expect(screen.getByText("Watching 1 agent for overlaps")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Waiting for 1 agent" })).toBeDisabled();
  });

  it("offers the merge once every conflict is settled", () => {
    draw({ agents: idle, resolved: { "src/cart.ts": "ivo" } });
    expect(screen.getByText("Settled", { selector: ".ui-crc__ptitle" })).toBeInTheDocument();
    expect(
      screen.getByText("cart.ts · lines 10–30", { selector: ".ui-crc__where" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Merge 2 branches" })).toBeEnabled();
  });

  it("says nothing changed when no agent touched a file", () => {
    draw({ agents: idle, files: files.map((file) => ({ path: file.path, edits: [] })) });
    expect(screen.getByText("No changes yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nothing to merge" })).toBeDisabled();
  });

  it("keeps untouched files plain rows and names the conflict in the file column", () => {
    const { container } = draw();
    const clean = container.querySelector('.ui-crc__row[data-state="clean"]');
    expect(clean?.tagName).toBe("DIV");
    expect(clean?.querySelector(".ui-crc__fname")?.textContent).toBe("nav.ts");
    const row = container.querySelector('.ui-crc__row[data-state="conflict"]');
    expect(row?.tagName).toBe("BUTTON");
    expect(row?.querySelector(".ui-crc__sr")?.textContent).toBe("Conflict: ");
    expect(row?.getAttribute("aria-pressed")).toBe("true");
  });

  it("describes each bar with its lines, the writing state and who it overlaps", () => {
    const { container } = draw();
    const tips = container.querySelectorAll<HTMLElement>(".ui-crc__tip");
    const mara = must(tips[0]);
    expect(mara.querySelector(".ui-crc__tipstate")?.textContent).toBe("Writing…");
    expect(mara.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 10–24 · overlaps Ivo");
    const ivo = must(tips[1]);
    expect(ivo.querySelector(".ui-crc__tipstate")?.textContent).toBe("Conflict");
    expect(ivo.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 18–30 · overlaps Mara");
    const single = must(tips[2]);
    expect(single.querySelector(".ui-crc__tipstate")?.textContent).toBe("Changed");
    expect(single.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 2–8");
    expect(container.querySelector(".ui-crc__bar-s[data-active]")).toBeInTheDocument();
  });

  it("shows the first conflict's ways without a press and focuses the pressed row", async () => {
    const user = userEvent.setup();
    const { container } = draw();
    const ways = screen.getByRole("radiogroup", { name: "Ways to settle src/cart.ts" });
    expect(within(ways).getAllByRole("radio")).toHaveLength(2);
    const row = must(
      container.querySelector<HTMLButtonElement>('button.ui-crc__row[data-state="conflict"]'),
    );
    await user.click(row);
    flush();
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Pick a way")).toBeInTheDocument();
  });

  it("keeps the picked way and fades the other one", async () => {
    const user = userEvent.setup();
    const onMerge = vi.fn();
    const { container } = draw({
      agents: idle,
      resolved: { "src/cart.ts": "mara" },
      onMerge,
    });
    const row = must(
      container.querySelector<HTMLButtonElement>('.ui-crc__row[data-state="settled"]'),
    );
    expect(row.querySelector(".ui-crc__sr")?.textContent).toBe("Settled: ");
    expect(container.querySelector('.ui-crc__bar-s[data-role="kept"]')).toBeInTheDocument();
    expect(container.querySelector('.ui-crc__bar-s[data-role="lost"]')).toBeInTheDocument();
    await user.click(row);
    flush();
    const ways = screen.getByRole("radiogroup");
    expect(screen.getByText("Settled")).toBeInTheDocument();
    expect(within(ways).getByRole("radio", { name: /Mara/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(ways).getByRole("radio", { name: /Ivo/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(within(ways).getByRole("radio", { name: /Ivo/ })).toHaveAttribute("data-lost", "");
    expect(within(ways).getByText("Kept")).toBeInTheDocument();
    const merge = screen.getByRole("button", { name: "Merge 2 branches" });
    expect(merge).toHaveAttribute("data-ready", "");
    await user.click(merge);
    flush();
    expect(onMerge).toHaveBeenCalledTimes(1);
  });

  it("falls back to each way's line range when it has no sentence", async () => {
    const user = userEvent.setup();
    const { container } = draw();
    await user.click(
      must(container.querySelector<HTMLButtonElement>('button.ui-crc__row[data-state="conflict"]')),
    );
    flush();
    expect(screen.queryAllByText(/^Changes /)).toHaveLength(0);
    await user.click(screen.getByRole("radio", { name: /Ivo.*Inline the tax call/ }));
    flush();
    expect(screen.getAllByRole("radio")[1]).toHaveAttribute("aria-checked", "true");
  });

  it("settles itself when resolved is left out", async () => {
    const user = userEvent.setup();
    const { container } = draw({ agents: idle });
    await user.click(screen.getByRole("radio", { name: /Ivo.*Inline the tax call/ }));
    flush();
    expect(container.querySelector('.ui-crc__row[data-state="settled"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Merge 2 branches" })).toBeEnabled();
    expect(container.querySelector('.ui-crc__bar-s[data-role="kept"]')).toBeInTheDocument();
    expect(container.querySelector('.ui-crc__bar-s[data-role="lost"]')).toBeInTheDocument();
  });

  it("counts files, open conflicts and kept picks per agent", () => {
    const { container } = draw({ resolved: { "src/cart.ts": "ivo" } });
    const heads = container.querySelectorAll<HTMLElement>(".ui-crc__head");
    const mara = must(heads[0]);
    const ivo = must(heads[1]);
    expect(mara.querySelector('[data-kpi="files"]')?.textContent).toBe("1File");
    expect(mara.querySelector('[data-kpi="conflicts"]')?.textContent).toBe("0Conflicts");
    expect(mara.querySelector('[data-kpi="conflicts"]')).toHaveAttribute("data-zero", "true");
    expect(ivo.querySelector('[data-kpi="files"]')?.textContent).toBe("2Files");
    expect(ivo.querySelector('[data-kpi="kept"]')?.textContent).toBe("1Kept");
    expect(mara.querySelector(".ui-crc__kpimodel")?.textContent).toBe("Opus 5.5 · fix/cart");
    expect(mara.querySelector(".ui-crc__kpistate")?.textContent).toBe("Working");
    expect(ivo.querySelector(".ui-crc__kpistate")?.textContent).toBe("Done");
  });
});
