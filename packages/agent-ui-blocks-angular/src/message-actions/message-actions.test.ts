import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MessageActions, MessageText } from "./message-actions";

function create(
  versions: number | string[] = 3,
  inputs: Record<string, unknown> = {},
): ComponentFixture<MessageActions> {
  const fixture = TestBed.createComponent(MessageActions);
  fixture.componentRef.setInput("versions", versions);
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<MessageActions>, name: string): HTMLButtonElement {
  const found = Array.from(root(fixture).querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === name || element.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
}

function text(fixture: ComponentFixture<MessageActions>, selector: string): string {
  return root(fixture).querySelector(selector)?.textContent?.trim() ?? "";
}

@Component({
  selector: "dz-message-text-test",
  imports: [MessageText],
  template: `<dz-message-text [version]="version()">{{ text() }}</dz-message-text>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TextHost {
  readonly version = input(0);
  readonly text = input("");
}

describe("MessageActions", () => {
  it("renders the four default actions with their own names", () => {
    const fixture = create();
    for (const name of ["Copy message", "Regenerate response", "Good response", "Read aloud"]) {
      expect(button(fixture, name)).toBeDefined();
    }
    expect(root(fixture).querySelector(".ui-mac__bar")?.getAttribute("role")).toBe("group");
    expect(root(fixture).querySelector(".ui-mac__bar")?.getAttribute("aria-label")).toBe(
      "Message actions",
    );
  });

  it("keeps the version switcher folded until there are two versions", () => {
    const fixture = create(1);
    const fold = root(fixture).querySelector(".ui-mac__versions");
    expect(fold?.getAttribute("data-open")).toBe(null);
    fixture.componentRef.setInput("versions", 3);
    fixture.detectChanges();
    expect(fold?.getAttribute("data-open")).toBe("");
    expect(root(fixture).querySelector(".ui-mac__count")?.getAttribute("aria-label")).toBe(
      "Version 3 of 3",
    );
  });

  it("steps through versions with the arrows and reports the pick", async () => {
    const fixture = create(3);
    const picked = vi.fn();
    fixture.componentInstance.onVersionChange.subscribe(picked);
    await userEvent.click(button(fixture, "Previous version"));
    fixture.detectChanges();
    expect(picked).toHaveBeenCalledWith(1);
    expect(root(fixture).querySelector(".ui-mac__count")?.getAttribute("aria-label")).toBe(
      "Version 2 of 3",
    );
    expect(button(fixture, "Previous version").disabled).toBe(false);
  });

  it("copies the text and flashes the check", async () => {
    const fixture = create(3, { text: "Hello there" });
    const copied = vi.fn();
    fixture.componentInstance.onCopy.subscribe(copied);
    await userEvent.click(button(fixture, "Copy message"));
    fixture.detectChanges();
    expect(copied).toHaveBeenCalledWith("Hello there");
    expect(button(fixture, "Copied").getAttribute("data-done")).toBe("");
    expect(text(fixture, ".ui-mac__sr")).toBe("Copied");
  });

  it("unfolds the feedback row on thumbs down and sends the picked reason", async () => {
    const fixture = create();
    const feedback = vi.fn();
    fixture.componentInstance.onFeedback.subscribe(feedback);
    const down = button(fixture, "Bad response");
    await userEvent.click(down);
    fixture.detectChanges();
    expect(down.getAttribute("aria-expanded")).toBe("true");
    expect(text(fixture, ".ui-mac__ask")).toBe("What went wrong?");
    expect(button(fixture, "Send").disabled).toBe(true);

    await userEvent.click(button(fixture, "Too long"));
    await userEvent.click(button(fixture, "Send"));
    fixture.detectChanges();
    expect(feedback).toHaveBeenNthCalledWith(1, { kind: "down" });
    expect(feedback).toHaveBeenNthCalledWith(2, { kind: "down", reason: "Too long" });
    const send = root(fixture).querySelector(".ui-mac__send");
    const sent = send?.querySelectorAll(".ui-mac__swap-item") ?? [];
    expect(sent[sent.length - 1]?.textContent?.trim()).toBe("Thanks!");
  });

  it("takes a vote back and reports the null pick", async () => {
    const fixture = create();
    const feedback = vi.fn();
    fixture.componentInstance.onFeedback.subscribe(feedback);
    const up = button(fixture, "Good response");
    await userEvent.click(up);
    fixture.detectChanges();
    expect(feedback).toHaveBeenCalledWith({ kind: "up" });
    await userEvent.click(up);
    fixture.detectChanges();
    expect(feedback).toHaveBeenLastCalledWith({ kind: null });
  });

  it("sends the typed words when the Other reason is picked", async () => {
    const fixture = create();
    const feedback = vi.fn();
    fixture.componentInstance.onFeedback.subscribe(feedback);
    await userEvent.click(button(fixture, "Bad response"));
    await userEvent.click(button(fixture, "Other"));
    const field = root(fixture).querySelector<HTMLInputElement>(
      'input[aria-label="What went wrong, in your words"]',
    )!;
    await userEvent.type(field, "Made it up");
    await userEvent.type(field, "{Enter}");
    fixture.detectChanges();
    expect(feedback).toHaveBeenLastCalledWith({ kind: "down", reason: "Made it up" });
  });

  it("escapes the feedback row and puts focus back on thumbs down", async () => {
    const fixture = create();
    await userEvent.click(button(fixture, "Bad response"));
    await userEvent.click(button(fixture, "Too long"));
    await userEvent.keyboard("{Escape}");
    fixture.detectChanges();
    const down = button(fixture, "Bad response");
    expect(down.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(down);
  });

  it("crossfades the message text between versions", () => {
    const fixture = TestBed.createComponent(TextHost);
    fixture.componentRef.setInput("version", 0);
    fixture.componentRef.setInput("text", "First words");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-mac-text")?.textContent?.trim()).toBe("First words");
    fixture.componentRef.setInput("version", 1);
    fixture.componentRef.setInput("text", "Second words");
    fixture.detectChanges();
    const items = root(fixture).querySelectorAll(".ui-mac-text__swap .ui-mac__swap-item");
    expect(items[items.length - 1]?.textContent?.trim()).toBe("Second words");
  });
});
