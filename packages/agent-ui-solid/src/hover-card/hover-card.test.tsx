import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderCard(unstyled = false) {
  return render(() => (
    <HoverCard>
      <HoverCardTrigger href="/team">Team</HoverCardTrigger>
      <HoverCardContent unstyled={unstyled} class="own">
        <p>Join the team page</p>
      </HoverCardContent>
    </HoverCard>
  ));
}

function cardOf(text: string) {
  return screen.getByText(text).closest<HTMLElement>(".ui-hover-card__content")!;
}

describe("HoverCard", () => {
  it("opens on hover and keeps the link as its trigger", async () => {
    const user = userEvent.setup();
    renderCard();
    flush();
    const link = screen.getByRole("link", { name: "Team" });
    expect(link.className).toBe("ui-hover-card__trigger");
    expect(link.getAttribute("href")).toBe("/team");
    await user.hover(link);
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    const card = cardOf("Join the team page");
    expect(card.className).toBe("ui-hover-card__content own");
    expect(card.hasAttribute("data-open")).toBe(true);
  });

  it("renders a custom trigger through asChild", () => {
    render(() => (
      <HoverCard>
        <HoverCardTrigger render={(props) => <button type="button" {...props} />}>
          Account
        </HoverCardTrigger>
        <HoverCardContent>Preview</HoverCardContent>
      </HoverCard>
    ));
    flush();
    expect(screen.getByRole("button", { name: "Account" }).className).toBe(
      "ui-hover-card__trigger",
    );
  });

  it("closes when the pointer leaves", async () => {
    const user = userEvent.setup();
    renderCard();
    flush();
    const link = screen.getByRole("link", { name: "Team" });
    await user.hover(link);
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    const card = cardOf("Join the team page");
    fireEvent.pointerLeave(link, { clientX: 1000, clientY: 1000, pointerType: "mouse" });
    await waitFor(() => expect(card.hasAttribute("data-open")).toBe(false));
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    renderCard(true);
    flush();
    await user.hover(screen.getByRole("link", { name: "Team" }));
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    expect(screen.getByText("Join the team page").parentElement?.className).toBe("own");
  });

  it("keeps the card closed until hover and forwards link attributes", () => {
    render(() => (
      <HoverCard>
        <HoverCardTrigger href="/account">Account</HoverCardTrigger>
        <HoverCardContent>Preview</HoverCardContent>
      </HoverCard>
    ));
    flush();
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/account");
    expect(screen.queryByText("Preview")).toBeNull();
  });

  it("opens and closes when the open prop toggles", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <HoverCard open={open()}>
        <HoverCardTrigger href="/account">Account</HoverCardTrigger>
        <HoverCardContent>Signal preview</HoverCardContent>
      </HoverCard>
    ));
    flush();
    expect(screen.queryByText("Signal preview")).toBeNull();
    setOpen(true);
    flush();
    await waitFor(() => expect(screen.getByText("Signal preview")).toBeInTheDocument());
    setOpen(false);
    flush();
    await waitFor(() => expect(screen.queryByText("Signal preview")).toBeNull());
  });
});
