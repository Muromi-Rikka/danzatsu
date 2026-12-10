import { describe, expect, it, vi, afterEach } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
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
    render(ToolCallCard, {
      props: {
        name: "search_web",
        status: "success",
        summary: "3 results",
        args: { query: "bun" },
        result: { hits: 3 },
        duration: 1200,
      },
    });
    const head = screen.getByRole("button", { name: /search_web/ });
    const body = document.querySelector(".ui-tclc__body");
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.getAttribute("aria-controls")).toBe(body?.getAttribute("id"));
    expect(body?.hasAttribute("inert")).toBe(true);
    await user.click(head);
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(body?.hasAttribute("inert")).toBe(false);
    expect(document.querySelector(".ui-tclc__code code")?.textContent).toBe(
      '{\n  "query": "bun"\n}',
    );
    expect(screen.getByText("1.2s")).toBeTruthy();
  });

  it("toggles from the keyboard", async () => {
    const user = userEvent.setup();
    render(ToolCallCard, {
      props: { name: "search_web", status: "success", args: { query: "bun" } },
    });
    const head = screen.getByRole("button", { name: /search_web/ });
    head.focus();
    await user.keyboard("{Enter}");
    expect(head.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("does not open itself when the open state is controlled", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(ToolCallCard, {
      props: { name: "search_web", status: "success", open: false, onOpenChange },
    });
    const head = screen.getByRole("button", { name: /search_web/ });
    await user.click(head);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on error, announces it and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(ToolCallCard, {
      props: { name: "deploy", status: "error", error: "Rate limited", onRetry },
    });
    const head = screen.getByRole("button", { name: /deploy/ });
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("deploy failed: Rate limited");
    expect(screen.getByText("Failed")).toBeTruthy();
    expect(screen.getByText("Rate limited")).toBeTruthy();
    expect(document.querySelector(".ui-tclc__retry")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("does not auto-open on error when openOnError is off", () => {
    render(ToolCallCard, {
      props: { name: "deploy", status: "error", error: "Nope", openOnError: false },
    });
    expect(screen.getByRole("button", { name: /deploy/ }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("auto-opens on a failure and closes again on the next run", async () => {
    const status = ref<ToolCallStatus>("success");
    const Host = defineComponent({
      setup: () => () => h(ToolCallCard, { name: "deploy", status: status.value }),
    });
    render(Host);
    await nextTick();
    const head = screen.getByRole("button", { name: /deploy/ });
    expect(head.getAttribute("aria-expanded")).toBe("false");
    status.value = "error";
    await nextTick();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    status.value = "running";
    await nextTick();
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("morphs the copy button into a copied state", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(ToolCallCard, {
      props: { name: "search_web", status: "success", args: { query: "bun" } },
    });
    const copy = screen.getByRole("button", { name: "Copy arguments" });
    await user.click(copy);
    await nextTick();
    expect(writeText).toHaveBeenCalledWith('{\n  "query": "bun"\n}');
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(copy.hasAttribute("data-copied")).toBe(true);
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("caps a tall block and opens it with Show all", async () => {
    const user = userEvent.setup();
    stubScrollHeight(400);
    render(ToolCallCard, {
      props: { name: "search_web", status: "success", defaultOpen: true, args: { query: "bun" } },
    });
    await nextTick();
    const code = document.querySelector(".ui-tclc__code");
    expect(code?.hasAttribute("data-capped")).toBe(true);
    const more = screen.getByRole("button", { name: "Show all" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    expect(code?.hasAttribute("data-capped")).toBe(false);
    expect(code?.hasAttribute("data-scroll")).toBe(false);
    expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
  });

  it("keeps a fully open block scrollable", async () => {
    const user = userEvent.setup();
    stubScrollHeight(900);
    render(ToolCallCard, {
      props: { name: "search_web", status: "success", defaultOpen: true, args: { query: "bun" } },
    });
    await nextTick();
    await user.click(screen.getByRole("button", { name: "Show all" }));
    expect(document.querySelector(".ui-tclc__code")?.hasAttribute("data-scroll")).toBe(true);
  });
});

describe("ToolCallGroup", () => {
  it("counts the tools it holds", async () => {
    render(ToolCallGroup, {
      slots: {
        default: () => [
          h(ToolCallCard, { name: "a", status: "success", duration: 1000 }),
          h(ToolCallCard, { name: "b", status: "success", duration: 2000 }),
        ],
      },
    });
    await nextTick();
    expect(screen.getByRole("button", { name: /Used 2 tools/ })).toBeTruthy();
    expect(screen.getByText(/3\.0s/)).toBeTruthy();
  });

  it("folds the cards and toggles from the keyboard", async () => {
    const user = userEvent.setup();
    render(ToolCallGroup, {
      slots: {
        default: () => [h(ToolCallCard, { name: "a", status: "success", duration: 1000 })],
      },
    });
    await nextTick();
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
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(list?.parentElement?.parentElement?.hasAttribute("inert")).toBe(false);
  });

  it("shimmers while a call runs and reports failures", async () => {
    render(ToolCallGroup, {
      slots: {
        default: () => [
          h(ToolCallCard, { name: "a", status: "running", startedAt: 0 }),
          h(ToolCallCard, { name: "b", status: "error", error: "Nope", duration: 400 }),
        ],
      },
    });
    await nextTick();
    const label = document.querySelector(".ui-tclc-group__label");
    expect(label?.classList.contains("ui-tclc__shine")).toBe(true);
    expect(label?.getAttribute("data-text")).toBe("Using tools…");
  });
});
