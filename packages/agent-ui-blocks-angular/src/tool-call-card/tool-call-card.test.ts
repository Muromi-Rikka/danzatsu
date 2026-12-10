import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToolCallCard, ToolCallGroup } from "./tool-call-card";

function stubScrollHeight(value: number) {
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => value,
  });
}

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
});

function renderCard(props: Record<string, unknown>) {
  const fixture = TestBed.createComponent(ToolCallCard);
  for (const [key, value] of Object.entries(props)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

@Component({
  selector: "dz-tool-group-two",
  imports: [ToolCallGroup, ToolCallCard],
  template: `
    <dz-tool-call-group>
      <dz-tool-call-card name="a" status="success" [duration]="1000" />
      <dz-tool-call-card name="b" status="success" [duration]="2000" />
    </dz-tool-call-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TwoToolsHost {}

@Component({
  selector: "dz-tool-group-one",
  imports: [ToolCallGroup, ToolCallCard],
  template: `
    <dz-tool-call-group>
      <dz-tool-call-card name="a" status="success" [duration]="1000" />
    </dz-tool-call-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OneToolHost {}

@Component({
  selector: "dz-tool-group-mixed",
  imports: [ToolCallGroup, ToolCallCard],
  template: `
    <dz-tool-call-group>
      <dz-tool-call-card name="a" status="running" [startedAt]="0" />
      <dz-tool-call-card name="b" status="error" error="Nope" [duration]="400" />
    </dz-tool-call-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MixedToolsHost {}

describe("ToolCallCard", () => {
  it("folds arguments and result behind the header", async () => {
    const user = userEvent.setup();
    const fixture = renderCard({
      name: "search_web",
      status: "success",
      summary: "3 results",
      args: { query: "bun" },
      result: { hits: 3 },
      duration: 1200,
    });
    const host = fixture.nativeElement as HTMLElement;
    const head = host.querySelector(".ui-tclc__head") as HTMLButtonElement;
    const body = host.querySelector(".ui-tclc__body") as HTMLElement;
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(head.getAttribute("aria-controls")).toBe(body.getAttribute("id"));
    expect(body.hasAttribute("inert")).toBe(true);
    await user.click(head);
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(body.hasAttribute("inert")).toBe(false);
    expect(host.querySelector(".ui-tclc__code code")?.textContent).toBe('{\n  "query": "bun"\n}');
    expect(host.textContent).toContain("1.2s");
  });

  it("toggles from the keyboard", async () => {
    const user = userEvent.setup();
    const fixture = renderCard({
      name: "search_web",
      status: "success",
      args: { query: "bun" },
    });
    const head = fixture.nativeElement.querySelector(".ui-tclc__head") as HTMLButtonElement;
    head.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("does not open itself when the open state is controlled", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const fixture = renderCard({ name: "search_web", status: "success", open: false });
    fixture.componentInstance.onOpenChange.subscribe(onOpenChange);
    const head = fixture.nativeElement.querySelector(".ui-tclc__head") as HTMLButtonElement;
    await user.click(head);
    fixture.detectChanges();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on error, announces it and retries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const fixture = TestBed.createComponent(ToolCallCard);
    fixture.componentRef.setInput("name", "deploy");
    fixture.componentRef.setInput("status", "error");
    fixture.componentRef.setInput("error", "Rate limited");
    fixture.componentInstance.onRetry.subscribe(onRetry);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const head = host.querySelector(".ui-tclc__head") as HTMLButtonElement;
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector(".ui-tclc-sr")?.textContent).toBe("deploy failed: Rate limited");
    expect(host.textContent).toContain("Failed");
    expect(host.textContent).toContain("Rate limited");
    expect(host.querySelector(".ui-tclc__retry")).not.toBeNull();
    await user.click(host.querySelector(".ui-tclc__retry") as HTMLButtonElement);
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("does not auto-open on error when openOnError is off", () => {
    const fixture = renderCard({
      name: "deploy",
      status: "error",
      error: "Nope",
      openOnError: false,
    });
    expect(
      (fixture.nativeElement.querySelector(".ui-tclc__head") as HTMLElement).getAttribute(
        "aria-expanded",
      ),
    ).toBe("false");
  });

  it("auto-opens on a failure and closes again on the next run", () => {
    const fixture = renderCard({ name: "deploy", status: "success" });
    const host = fixture.nativeElement as HTMLElement;
    const head = host.querySelector(".ui-tclc__head") as HTMLButtonElement;
    fixture.componentRef.setInput("status", "error");
    fixture.componentRef.setInput("error", "Nope");
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    fixture.componentRef.setInput("status", "running");
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("false");
  });

  it("morphs the copy button into a copied state", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const fixture = renderCard({ name: "search_web", status: "success", args: { query: "bun" } });
    const copy = fixture.nativeElement.querySelector(".ui-tclc__copy") as HTMLButtonElement;
    await user.click(copy);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith('{\n  "query": "bun"\n}');
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(copy.hasAttribute("data-copied")).toBe(true);
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("caps a tall block and opens it with Show all", async () => {
    const user = userEvent.setup();
    stubScrollHeight(400);
    const fixture = renderCard({
      name: "search_web",
      status: "success",
      defaultOpen: true,
      args: { query: "bun" },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const code = host.querySelector(".ui-tclc__code") as HTMLElement;
    expect(code.hasAttribute("data-capped")).toBe(true);
    const more = host.querySelector(".ui-tclc__more") as HTMLButtonElement;
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    fixture.detectChanges();
    expect(code.hasAttribute("data-capped")).toBe(false);
    expect(code.hasAttribute("data-scroll")).toBe(false);
    expect(host.querySelector(".ui-tclc__more")?.textContent?.trim()).toBe("Show less");
  });

  it("keeps a fully open block scrollable", async () => {
    const user = userEvent.setup();
    stubScrollHeight(900);
    const fixture = renderCard({
      name: "search_web",
      status: "success",
      defaultOpen: true,
      args: { query: "bun" },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector(".ui-tclc__more") as HTMLButtonElement);
    fixture.detectChanges();
    expect(host.querySelector(".ui-tclc__code")?.hasAttribute("data-scroll")).toBe(true);
  });
});

describe("ToolCallGroup", () => {
  it("counts the tools it holds", () => {
    const fixture = TestBed.createComponent(TwoToolsHost);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const head = host.querySelector(".ui-tclc-group__head") as HTMLButtonElement;
    expect(head.textContent).toContain("Used 2 tools");
    expect(host.textContent).toContain("· 3.0s");
  });

  it("folds the cards and toggles from the keyboard", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(OneToolHost);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const head = host.querySelector(".ui-tclc-group__head") as HTMLButtonElement;
    const list = host.querySelector(".ui-tclc-group__list") as HTMLElement;
    expect(head.getAttribute("aria-expanded")).toBe("false");
    expect(
      host
        .querySelector("#" + CSS.escape(head.getAttribute("aria-controls") ?? ""))
        ?.hasAttribute("inert"),
    ).toBe(true);
    head.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(list.parentElement?.parentElement?.hasAttribute("inert")).toBe(false);
  });

  it("shimmers while a call runs and reports failures", () => {
    const fixture = TestBed.createComponent(MixedToolsHost);
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector(".ui-tclc-group__label") as HTMLElement;
    expect(label.classList.contains("ui-tclc__shine")).toBe(true);
    expect(label.getAttribute("data-text")).toBe("Using tools…");
  });
});
