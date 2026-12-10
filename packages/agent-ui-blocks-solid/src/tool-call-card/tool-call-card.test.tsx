import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { ToolCallCard, ToolCallGroup, type ToolCallStatus } from "./tool-call-card";

function stubScrollHeight(value: number) {
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => value,
  });
}

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
});

describe("ToolCallCard", () => {
  it("folds arguments and result behind the header", async () => {
    const user = userEvent.setup();
    render(() => (
      <ToolCallCard
        name="search_web"
        status="success"
        summary="3 results"
        args={{ query: "bun" }}
        result={{ hits: 3 }}
        duration={1200}
      />
    ));
    flush();
    const head = screen.getByRole("button", { name: /search_web/ });
    const body = document.querySelector(".ui-tclc__body");
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.getAttribute("aria-controls")).toBe(body?.getAttribute("id"));
    expect(body?.hasAttribute("inert")).toBe(true);
    await user.click(head);
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(body?.hasAttribute("inert")).toBe(false);
    expect(document.querySelector(".ui-tclc__code code")?.textContent).toBe(
      '{\n  "query": "bun"\n}',
    );
    expect(screen.getByText("1.2s")).toBeTruthy();
  });

  it("toggles from the keyboard", async () => {
    const user = userEvent.setup();
    render(() => <ToolCallCard name="search_web" status="success" args={{ query: "bun" }} />);
    flush();
    const head = screen.getByRole("button", { name: /search_web/ });
    head.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("does not open itself when the open state is controlled", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(() => (
      <ToolCallCard name="search_web" status="success" open={false} onOpenChange={onOpenChange} />
    ));
    flush();
    const head = screen.getByRole("button", { name: /search_web/ });
    await user.click(head);
    flush();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on error, announces it and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(() => (
      <ToolCallCard name="deploy" status="error" error="Rate limited" onRetry={onRetry} />
    ));
    flush();
    const head = screen.getByRole("button", { name: /deploy/ });
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("deploy failed: Rate limited");
    expect(screen.getByText("Failed")).toBeTruthy();
    expect(screen.getByText("Rate limited")).toBeTruthy();
    expect(document.querySelector(".ui-tclc__retry")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    flush();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("does not auto-open on error when openOnError is off", () => {
    render(() => <ToolCallCard name="deploy" status="error" error="Nope" openOnError={false} />);
    flush();
    expect(screen.getByRole("button", { name: /deploy/ }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("auto-opens on a failure and closes again on the next run", () => {
    const [status, setStatus] = createSignal<ToolCallStatus>("success");
    render(() => <ToolCallCard name="deploy" status={status()} />);
    flush();
    const head = screen.getByRole("button", { name: /deploy/ });
    expect(head.getAttribute("aria-expanded")).toBe("false");
    setStatus("error");
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    setStatus("running");
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("morphs the copy button into a copied state", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(() => <ToolCallCard name="search_web" status="success" args={{ query: "bun" }} />);
    flush();
    const copy = screen.getByRole("button", { name: "Copy arguments" });
    await user.click(copy);
    flush();
    expect(writeText).toHaveBeenCalledWith('{\n  "query": "bun"\n}');
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(copy.hasAttribute("data-copied")).toBe(true);
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("caps a tall block and opens it with Show all", async () => {
    const user = userEvent.setup();
    stubScrollHeight(400);
    render(() => (
      <ToolCallCard name="search_web" status="success" defaultOpen args={{ query: "bun" }} />
    ));
    flush();
    const code = document.querySelector(".ui-tclc__code");
    expect(code?.hasAttribute("data-capped")).toBe(true);
    const more = screen.getByRole("button", { name: "Show all" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    flush();
    expect(code?.hasAttribute("data-capped")).toBe(false);
    expect(code?.hasAttribute("data-scroll")).toBe(false);
    expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
  });

  it("keeps a fully open block scrollable", async () => {
    const user = userEvent.setup();
    stubScrollHeight(900);
    render(() => (
      <ToolCallCard name="search_web" status="success" defaultOpen args={{ query: "bun" }} />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Show all" }));
    flush();
    expect(document.querySelector(".ui-tclc__code")?.hasAttribute("data-scroll")).toBe(true);
  });
});

describe("ToolCallGroup", () => {
  it("counts the tools it holds", () => {
    render(() => (
      <ToolCallGroup>
        <ToolCallCard name="a" status="success" duration={1000} />
        <ToolCallCard name="b" status="success" duration={2000} />
      </ToolCallGroup>
    ));
    flush();
    expect(screen.getByRole("button", { name: /Used 2 tools/ })).toBeTruthy();
    expect(screen.getByText(/3\.0s/)).toBeTruthy();
  });

  it("folds the cards and toggles from the keyboard", async () => {
    const user = userEvent.setup();
    render(() => (
      <ToolCallGroup>
        <ToolCallCard name="a" status="success" duration={1000} />
      </ToolCallGroup>
    ));
    flush();
    const head = screen.getByRole("button", { name: /Used 1 tool/ });
    const list = document.querySelector(".ui-tclc-group__list");
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(
      document
        .querySelector("#" + CSS.escape(head.getAttribute("aria-controls") ?? ""))
        ?.hasAttribute("inert"),
    ).toBe(true);
    head.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(list?.parentElement?.parentElement?.hasAttribute("inert")).toBe(false);
  });

  it("shimmers while a call runs and reports failures", () => {
    render(() => (
      <ToolCallGroup>
        <ToolCallCard name="a" status="running" startedAt={0} />
        <ToolCallCard name="b" status="error" error="Nope" duration={400} />
      </ToolCallGroup>
    ));
    flush();
    const label = document.querySelector(".ui-tclc-group__label");
    expect(label?.classList.contains("ui-tclc__shine")).toBe(true);
    expect(label?.getAttribute("data-text")).toBe("Using tools…");
  });
});
