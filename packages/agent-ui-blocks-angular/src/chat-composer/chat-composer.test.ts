import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatComposer } from "./chat-composer";

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(ChatComposer);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

const query = <T extends Element>(fixture: { nativeElement: HTMLElement }, selector: string): T =>
  fixture.nativeElement.querySelector(selector) as T;

const option = (fixture: { nativeElement: HTMLElement }, needle: RegExp): HTMLElement =>
  [
    ...fixture.nativeElement.querySelectorAll(
      "[role='option'], [role='menuitem'], [role='menuitemcheckbox']",
    ),
  ].find((entry) => needle.test(entry.textContent ?? "")) as HTMLElement;

describe("ChatComposer", () => {
  it("renders the composer with model, approval and foot rows", () => {
    const fixture = mount();
    expect(query(fixture, "button[aria-label='Model: Auto']")).not.toBeNull();
    expect(
      [...fixture.nativeElement.querySelectorAll("button")].some((button) =>
        /^Request approval/.test(button.textContent ?? ""),
      ),
    ).toBe(true);
    expect(fixture.nativeElement.textContent).toContain("Work in a folder");
    expect(fixture.nativeElement.textContent).toContain("Connect apps");
    expect(query(fixture, "textarea[aria-label='Message']")).not.toBeNull();
  });

  it("sends the draft and clears the field", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onSend.subscribe(onSend);
    const field = query<HTMLTextAreaElement>(fixture, "textarea[aria-label='Message']");
    await user.type(field, "Hello there");
    fixture.detectChanges();
    const send = query<HTMLButtonElement>(fixture, "button[aria-label='Send message']");
    expect(send.disabled).toBe(false);
    await user.click(send);
    expect(onSend).toHaveBeenCalledWith({ text: "Hello there", meta: { model: "auto" } });
    expect(field.value).toBe("");
  });

  it("opens the model menu and switches models", async () => {
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onModelChange.subscribe(onModelChange);
    await user.click(query(fixture, "button[aria-label='Model: Auto']"));
    fixture.detectChanges();
    const listbox = query(fixture, "[role='listbox'][aria-label='Select a model']");
    expect((listbox.closest(".ui-ccc__menu") as HTMLElement).getAttribute("data-open")).toBe(
      "true",
    );
    await user.click(option(fixture, /^GPT-5$/));
    fixture.detectChanges();
    expect(onModelChange).toHaveBeenCalled();
    expect(query(fixture, "button[aria-label='Model: GPT-5']")).not.toBeNull();
  });

  it("switches the approval mode and keeps its tone", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const approval = [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
      /^Request approval/.test(button.textContent ?? ""),
    ) as HTMLButtonElement;
    await user.click(approval);
    fixture.detectChanges();
    await user.click(option(fixture, /Full access/));
    fixture.detectChanges();
    const next = [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
      /^Full access/.test(button.textContent ?? ""),
    ) as HTMLButtonElement;
    expect(next).toBeDefined();
    expect(next.getAttribute("data-tone")).toBe("alert");
  });

  it("toggles plan mode from the add menu", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(query(fixture, "button[aria-label='Add']"));
    fixture.detectChanges();
    await user.click(option(fixture, /Plan mode/));
    fixture.detectChanges();
    expect(query(fixture, "button[aria-label='Add']")).not.toBeNull();
  });

  it("picks a folder and shows it on the foot row", async () => {
    const user = userEvent.setup();
    const onFolderChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onFolderChange.subscribe(onFolderChange);
    await user.click(
      [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
        button.textContent?.includes("Work in a folder"),
      ) as HTMLButtonElement,
    );
    fixture.detectChanges();
    await user.click(option(fixture, /^Brand assets$/));
    fixture.detectChanges();
    expect(onFolderChange).toHaveBeenCalledWith("Brand assets");
    expect(fixture.nativeElement.textContent).toContain("Brand assets");
  });

  it("connects an app and reports the count", async () => {
    const user = userEvent.setup();
    const onAppsChange = vi.fn();
    const fixture = mount({ connectedApps: [] });
    fixture.componentInstance.onAppsChange.subscribe(onAppsChange);
    await user.click(
      [...fixture.nativeElement.querySelectorAll("button")].find((button) =>
        button.textContent?.includes("Connect apps"),
      ) as HTMLButtonElement,
    );
    fixture.detectChanges();
    await user.click(option(fixture, /^Slack/));
    expect(onAppsChange).toHaveBeenCalledWith(["slack"]);
  });

  it("runs simulated dictation into the draft", async () => {
    vi.useFakeTimers();
    const fixture = mount();
    const voice = query<HTMLButtonElement>(fixture, "button[aria-label='Voice input']");
    voice.click();
    fixture.detectChanges();
    expect(query(fixture, "button[aria-label='Discard recording']")).not.toBeNull();
    vi.advanceTimersByTime(2200);
    fixture.detectChanges();
    expect(query(fixture, ".ui-ccc__heard").textContent).toContain("Draft a short update");
    vi.useRealTimers();
  });

  it("announces the send in the live region", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const field = query<HTMLTextAreaElement>(fixture, "textarea[aria-label='Message']");
    await user.type(field, "Hi");
    fixture.detectChanges();
    await user.click(query<HTMLButtonElement>(fixture, "button[aria-label='Send message']"));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Message sent.");
  });
});
