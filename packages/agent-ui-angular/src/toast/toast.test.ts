import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster, useToast } from "./toast";

@Component({
  selector: "dz-toast-test",
  imports: [Toaster],
  template: `
    <button type="button" (click)="plain()">Plain</button>
    <button type="button" (click)="notify()">Notify</button>
    <button type="button" (click)="clear()">Clear</button>
    <dz-toaster [unstyled]="unstyled()"></dz-toaster>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly opened = output<boolean>();
  protected readonly toasts = useToast();

  plain() {
    this.toasts.toast("Plain");
  }

  notify() {
    this.toasts.toast.success("Saved", { description: "All changes stored" });
    this.opened.emit(true);
  }

  clear() {
    this.toasts.dismiss();
  }
}

afterEach(() => {
  useToast().dismiss();
  document.body.replaceChildren();
});

function createHost() {
  TestBed.configureTestingModule({ imports: [TestHost] });
  const fixture = TestBed.createComponent(TestHost);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  return fixture;
}

function button(fixture: ComponentFixture<TestHost>, name: string) {
  const match = Array.from(fixture.nativeElement.querySelectorAll("button")).find(
    (item) => item.textContent?.trim() === name,
  );
  if (!match) throw new Error(`no button named ${name}`);
  return match as HTMLButtonElement;
}

describe("Toast", () => {
  it("shows a toast from useToast with its type and parts", async () => {
    const user = userEvent.setup();
    const fixture = createHost();
    await user.click(button(fixture, "Notify"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain("Saved");
    });
    const element = fixture.nativeElement as HTMLElement;
    const title = element.querySelector(".ui-toast__title") as HTMLElement;
    expect(title).not.toBeNull();
    const toast = title.closest(".ui-toast") as HTMLElement;
    expect(toast.getAttribute("data-type")).toBe("success");
    expect(element.querySelector(".ui-toast__description")?.textContent).toBe("All changes stored");
    expect(toast.querySelector(".ui-toast__close")).not.toBeNull();
    expect(element.querySelector(".ui-toast-region")).not.toBeNull();
  });

  it("dismisses a toast through useToast", async () => {
    const user = userEvent.setup();
    const fixture = createHost();
    await user.click(button(fixture, "Notify"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain("Saved");
    });
    await user.click(button(fixture, "Clear"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain("Saved");
    });
  });

  it("dismisses a toast with the close part", async () => {
    const user = userEvent.setup();
    const fixture = createHost();
    await user.click(button(fixture, "Notify"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(".ui-toast__close")).not.toBeNull();
    });
    const close = fixture.nativeElement.querySelector(".ui-toast__close") as HTMLButtonElement;
    await user.click(close);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain("Saved");
    });
  });

  it("renders an unstyled region without ui- classes", async () => {
    const user = userEvent.setup();
    const fixture = createHost();
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    await user.click(button(fixture, "Plain"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-slot="toast"]')).not.toBeNull();
    });
    const element = fixture.nativeElement as HTMLElement;
    const toast = element.querySelector('[data-slot="toast"]') as HTMLElement;
    expect(element.querySelector(".ui-toast-region")).toBeNull();
    expect(toast.querySelector(".ui-toast__title")).toBeNull();
    expect(toast.textContent).toContain("Plain");
  });

  it("fires onOpenChange when a toast appears", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    const fixture = createHost();
    fixture.componentInstance.opened.subscribe(spy);
    await user.click(button(fixture, "Notify"));
    expect(spy).toHaveBeenCalledWith(true);
  });
});
