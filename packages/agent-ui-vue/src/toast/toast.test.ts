import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Toaster, useToast } from "./toast";

const Plain = defineComponent({
  name: "Plain",
  setup() {
    const { toast } = useToast();
    return () => [
      h("button", { onClick: () => toast("Plain") }, "Plain"),
      h(Toaster, { unstyled: true }),
    ];
  },
});

const Demo = defineComponent({
  name: "Demo",
  props: { onOpenChange: { type: Function, default: undefined } },
  setup(props) {
    const { toast, dismiss } = useToast();
    return () => [
      h(
        "button",
        {
          onClick: () => {
            toast.success("Saved", { description: "All changes stored" });
            (props.onOpenChange as ((open: boolean) => void) | undefined)?.(true);
          },
        },
        "Notify",
      ),
      h("button", { onClick: () => dismiss() }, "Clear"),
      h(Toaster),
    ];
  },
});

afterEach(() => {
  useToast().dismiss();
});

describe("Toast", () => {
  it("shows a toast from useToast with its type and parts", async () => {
    const user = userEvent.setup();
    render(Demo);
    await user.click(screen.getByRole("button", { name: "Notify" }));
    const title = await screen.findByText("Saved");
    expect(title.className).toBe("ui-toast__title");
    const toast = title.closest(".ui-toast") as HTMLElement;
    expect(toast.getAttribute("data-type")).toBe("success");
    expect(screen.getByText("All changes stored").className).toBe("ui-toast__description");
    expect(toast.querySelector(".ui-toast__close")).toBeTruthy();
    expect(document.querySelector(".ui-toast-region")).toBeTruthy();
  });

  it("dismisses a toast through useToast", async () => {
    const user = userEvent.setup();
    render(Demo);
    await user.click(screen.getByRole("button", { name: "Notify" }));
    await screen.findByText("Saved");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("dismisses a toast with the close part", async () => {
    const user = userEvent.setup();
    render(Demo);
    await user.click(screen.getByRole("button", { name: "Notify" }));
    await screen.findByText("Saved");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("renders an unstyled region without ui- classes", async () => {
    const user = userEvent.setup();
    render(Plain);
    await user.click(screen.getByRole("button", { name: "Plain" }));
    await waitFor(() => expect(document.querySelector('[data-slot="toast"]')).toBeTruthy());
    const toast = document.querySelector('[data-slot="toast"]') as HTMLElement;
    expect(document.querySelector(".ui-toast-region")).toBeNull();
    expect(toast.querySelector(".ui-toast__title")).toBeNull();
    expect(toast.textContent).toContain("Plain");
  });

  it("fires onOpenChange when a toast appears", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(Demo, { props: { onOpenChange } });
    await user.click(screen.getByRole("button", { name: "Notify" }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
