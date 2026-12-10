import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Toaster, useToast } from "./toast";

function Demo(props: { onOpenChange?: (open: boolean) => void } = {}) {
  const { toast, dismiss } = useToast();
  return (
    <>
      <button
        onClick={() => {
          toast.success("Saved", { description: "All changes stored" });
          props.onOpenChange?.(true);
        }}
      >
        Notify
      </button>
      <button onClick={() => dismiss()}>Clear</button>
      <Toaster />
    </>
  );
}

afterEach(() => {
  useToast().dismiss();
});

describe("Toast", () => {
  it("shows a toast from useToast with its type and parts", async () => {
    const user = userEvent.setup();
    render(() => <Demo />);
    flush();
    await user.click(screen.getByRole("button", { name: "Notify" }));
    const title = await screen.findByText("Saved");
    expect(title.className).toBe("ui-toast__title");
    const toast = title.closest<HTMLElement>(".ui-toast")!;
    expect(toast.getAttribute("data-type")).toBe("success");
    expect(screen.getByText("All changes stored").className).toBe("ui-toast__description");
    expect(toast.querySelector(".ui-toast__close")).toBeTruthy();
    expect(document.querySelector(".ui-toast-region")).toBeTruthy();
  });

  it("dismisses a toast through useToast", async () => {
    const user = userEvent.setup();
    render(() => <Demo />);
    flush();
    await user.click(screen.getByRole("button", { name: "Notify" }));
    await screen.findByText("Saved");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("dismisses a toast with the close part", async () => {
    const user = userEvent.setup();
    render(() => <Demo />);
    flush();
    await user.click(screen.getByRole("button", { name: "Notify" }));
    await screen.findByText("Saved");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("renders an unstyled region without ui- classes", async () => {
    const user = userEvent.setup();
    function Plain() {
      const { toast } = useToast();
      return (
        <>
          <button onClick={() => toast("Plain")}>Plain</button>
          <Toaster unstyled />
        </>
      );
    }
    render(() => <Plain />);
    flush();
    await user.click(screen.getByRole("button", { name: "Plain" }));
    await waitFor(() => expect(document.querySelector('[data-slot="toast"]')).toBeTruthy());
    const toast = document.querySelector<HTMLElement>('[data-slot="toast"]')!;
    expect(document.querySelector(".ui-toast-region")).toBeNull();
    expect(toast.querySelector(".ui-toast__title")).toBeNull();
    expect(toast.textContent).toContain("Plain");
  });

  it("fires onOpenChange when a toast appears", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(() => <Demo onOpenChange={onOpenChange} />);
    flush();
    await user.click(screen.getByRole("button", { name: "Notify" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("reacts when the region class changes after render", () => {
    const [extra, setExtra] = createSignal("first");
    render(() => <Toaster class={extra()} />);
    flush();
    const region = document.querySelector<HTMLElement>(".ui-toast-region")!;
    expect(region.className).toBe("ui-toast-region first");
    setExtra("second");
    flush();
    expect(region.className).toBe("ui-toast-region second");
  });
});
