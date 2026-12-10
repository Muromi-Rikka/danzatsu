import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WritingAssistant } from "./writing-assistant";

function create(inputs: Record<string, unknown> = {}): ComponentFixture<WritingAssistant> {
  const fixture = TestBed.createComponent(WritingAssistant);
  fixture.componentRef.setInput("speech", "simulate");
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<WritingAssistant>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<WritingAssistant>, name: string): HTMLButtonElement {
  const found = Array.from(root(fixture).querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === name || element.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
}

function message(fixture: ComponentFixture<WritingAssistant>): HTMLTextAreaElement {
  return root(fixture).querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')!;
}

function hasText(fixture: ComponentFixture<WritingAssistant>, text: string): boolean {
  return (root(fixture).textContent ?? "").includes(text);
}

describe("WritingAssistant", () => {
  it("opens on the welcome view with greeting and suggestion chips", () => {
    const fixture = create();
    expect(hasText(fixture, "What should we write?")).toBe(true);
    for (const chip of ["Polish my email", "Make it shorter", "Fix the tone", "Draft a reply"]) {
      expect(button(fixture, chip)).toBeDefined();
    }
    expect(message(fixture)).toBeDefined();
    expect(button(fixture, "Dictate")).toBeDefined();
  });

  it("sends a message and streams the sample writer's reply word by word", async () => {
    const respond = vi.fn(() => "One two three four five.");
    const fixture = create({ respond });
    const user = userEvent.setup();
    await user.type(message(fixture), "Fix the tone");
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(hasText(fixture, "Fix the tone")).toBe(true);
    expect(respond).toHaveBeenCalledWith("Fix the tone");

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        const reply = root(fixture).querySelector(".ui-wac__msg--assistant");
        expect(reply?.textContent?.trim()).toBe("One two");
      },
      { interval: 5 },
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "One two three four five.")).toBe(true);
      expect(root(fixture).querySelector('[aria-label="Writing"]')).toBeNull();
      expect(message(fixture).value).toBe("");
    });
  });

  it("answers a suggestion chip with its own canned reply", async () => {
    const fixture = create();
    const user = userEvent.setup();
    await user.click(button(fixture, "Fix the tone"));
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(
          hasText(
            fixture,
            "I softened the opening and swapped the direct ask for a question, so it sounds friendly but still clear about the deadline.",
          ),
        ).toBe(true);
      },
      { timeout: 5_000, interval: 20 },
    );
  });

  it("shows the writing shimmer while waiting for the reply", async () => {
    const { promise, resolve } = Promise.withResolvers<string>();
    const respond = vi.fn(() => promise);
    const fixture = create({ respond });
    const user = userEvent.setup();
    await user.type(message(fixture), "Hi");
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(hasText(fixture, "Writing…")).toBe(true);
    resolve("Done.");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "Done.")).toBe(true);
    });
  });

  it("runs simulated dictation into the field and sends it", async () => {
    const fixture = create();
    const user = userEvent.setup();
    await user.click(button(fixture, "Dictate"));
    fixture.detectChanges();
    expect(button(fixture, "Stop dictation").getAttribute("aria-pressed")).toBe("true");
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(message(fixture).value).toBe(
          "Write a friendly reminder that the report is due on Friday",
        );
      },
      { timeout: 4000 },
    );
  });

  it("starts a new chat and returns to the welcome view", async () => {
    const fixture = create({ respond: () => "Sure." });
    const user = userEvent.setup();
    await user.type(message(fixture), "Hi");
    await user.keyboard("{Enter}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "Sure.")).toBe(true);
    });
    const fresh = button(fixture, "New chat");
    expect(fresh.getAttribute("tabindex")).toBe("0");
    await user.click(fresh);
    fixture.detectChanges();
    expect(hasText(fixture, "What should we write?")).toBe(true);
  });
});
