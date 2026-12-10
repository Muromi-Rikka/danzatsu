import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentInbox, type AgentInboxProps, type AgentTask } from "./agent-inbox";

const tasks: AgentTask[] = [
  {
    id: "migrate",
    title: "Migrate users table",
    description: "Split users into accounts and profiles.",
    agent: "Opus 5.5",
    status: "waiting",
    tools: 14,
    sources: 9,
    steps: [{ label: "Dry run on staging – no errors", time: "2m ago" }],
  },
  {
    id: "crm",
    title: "Clean up CRM contacts",
    agent: "Haiku 5.5",
    status: "failed",
    steps: [{ label: "Merge stopped – API rate limit (429)", time: "7m ago" }],
  },
  {
    id: "digest",
    title: "Weekly metrics digest",
    agent: "Haiku 5.5",
    status: "done",
    elapsed: 252_000,
    tools: 8,
    sources: 3,
  },
];

function mount(
  inputs: Partial<AgentInboxProps> = {},
  wire: (component: AgentInbox) => void = () => {},
): ComponentFixture<AgentInbox> {
  const fixture = TestBed.createComponent(AgentInbox);
  fixture.componentRef.setInput("tasks", tasks);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  wire(fixture.componentInstance);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentInbox>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function lane(element: HTMLElement, label: string): HTMLElement {
  const found = element.querySelector<HTMLElement>(`.ui-aic__lane[aria-label='${label}']`);
  if (!found) throw new Error(`lane not found: ${label}`);
  return found;
}

function card(element: HTMLElement, title: string): HTMLElement {
  const found = [...element.querySelectorAll<HTMLElement>(".ui-aic__card")].find((node) =>
    node.textContent?.includes(title),
  );
  if (!found) throw new Error(`card not found: ${title}`);
  return found;
}

function main(element: HTMLElement): HTMLButtonElement {
  const found = element.querySelector<HTMLButtonElement>(".ui-aic__card-main");
  if (!found) throw new Error("card main not found");
  return found;
}

function button(element: HTMLElement, label: string): HTMLButtonElement {
  const found = [...element.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) => node.textContent?.replace(/\s+/g, " ").trim() === label,
  );
  if (!found) throw new Error(`button not found: ${label}`);
  return found;
}

function click(element: Element): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

describe("AgentInbox", () => {
  it("groups tasks into needs-you, running and done", () => {
    const fixture = mount();
    const element = root(fixture);
    expect(lane(element, "Needs you").textContent).toContain("Migrate users table");
    expect(lane(element, "Needs you").textContent).toContain("Clean up CRM contacts");
    expect(element.querySelector(".ui-aic__lane[aria-label='Running']")).not.toBeNull();
    expect(element.textContent).toContain("4m 12s");
    expect(
      element
        .querySelector<HTMLElement>("button[role='radio'][aria-checked='true']")
        ?.textContent?.trim(),
    ).toBe("Board");
  });

  it("keeps a closed card's details inert and opens them in place", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = root(fixture);
    const target = main(card(element, "Migrate users table"));
    const fold = element.querySelector<HTMLElement>(".ui-aic__fold");
    expect(target.getAttribute("aria-expanded")).toBe("false");
    expect(fold?.getAttribute("inert")).toBe("");

    await user.click(target);
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("true");
    expect(fold?.hasAttribute("inert")).toBe(false);
    expect(fold?.getAttribute("data-open")).toBe("");
    expect(element.querySelector(".ui-aic__card[data-open]")).not.toBeNull();
    expect(button(element, "Approve")).not.toBeNull();
    expect(button(element, "Reject")).not.toBeNull();
    expect(element.textContent).toContain("Opus 5.5");
    expect(element.textContent).toContain("Dry run on staging – no errors");
  });

  it("opens a card with the keyboard", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const target = main(card(root(fixture), "Migrate users table"));
    target.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes the open card on Escape and puts focus back on it", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const target = main(card(root(fixture), "Migrate users table"));
    await user.click(target);
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("true");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("false");
    expect(target).toHaveFocus();
  });

  it("approves a waiting card through the handler", async () => {
    const onApprove = vi.fn();
    const user = userEvent.setup();
    const fixture = mount({}, (component) => component.onApprove.subscribe(onApprove));
    const element = root(fixture);
    const target = main(card(element, "Migrate users table"));
    await user.click(target);
    fixture.detectChanges();
    await user.click(button(element, "Approve"));
    expect(onApprove).toHaveBeenCalledWith(tasks[0]);
    expect(target.getAttribute("aria-expanded")).toBe("true");
  });

  it("moves an approved task to running without a handler", () => {
    vi.useFakeTimers();
    try {
      const fixture = mount();
      const element = root(fixture);
      click(main(card(element, "Migrate users table")));
      click(button(element, "Approve"));
      fixture.detectChanges();
      vi.advanceTimersByTime(950);
      fixture.detectChanges();
      expect(lane(element, "Running").textContent).toContain("Migrate users table");
      expect(element.textContent).toContain("You approved – continuing");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the new state in place, then moves the card after the settle window", () => {
    vi.useFakeTimers();
    try {
      const fixture = mount();
      const element = root(fixture);
      click(main(card(element, "Migrate users table")));
      click(button(element, "Approve"));
      fixture.detectChanges();

      const target = element.querySelector<HTMLElement>("[data-id='migrate']");
      expect(target?.getAttribute("data-status")).toBe("running");
      expect(lane(element, "Needs you").textContent).toContain("Migrate users table");

      vi.advanceTimersByTime(500);
      fixture.detectChanges();
      expect(lane(element, "Needs you").textContent).toContain("Migrate users table");

      vi.advanceTimersByTime(400);
      fixture.detectChanges();
      expect(
        element.querySelector<HTMLElement>("[data-id='migrate']")?.getAttribute("data-status"),
      ).toBe("running");
      expect(lane(element, "Running").textContent).toContain("Migrate users table");
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns a waiting card failed when rejected without a handler", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = root(fixture);
    await user.click(main(card(element, "Migrate users table")));
    fixture.detectChanges();
    await user.click(button(element, "Reject"));
    fixture.detectChanges();
    const target = element.querySelector<HTMLElement>("[data-id='migrate']");
    expect(target?.getAttribute("data-status")).toBe("failed");
    expect(target?.textContent).toContain("Failed");
    expect(target?.textContent).toContain("You rejected the request");
    expect(target?.querySelector(".ui-aic__state")?.getAttribute("data-bare")).toBe("");
  });

  it("retries a failed card and starts its clock over", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = root(fixture);
    await user.click(main(card(element, "Clean up CRM contacts")));
    fixture.detectChanges();
    await user.click(button(element, "Retry"));
    fixture.detectChanges();
    const target = element.querySelector<HTMLElement>("[data-id='crm']");
    expect(target?.getAttribute("data-status")).toBe("running");
    expect(target?.textContent).toContain("0s");
    expect(target?.textContent).toContain("Retrying");
  });

  it("shows only the last four steps in the fold", async () => {
    const user = userEvent.setup();
    const long: AgentTask = {
      ...tasks[0]!,
      steps: ["One", "Two", "Three", "Four", "Five", "Six"].map((label) => ({ label })),
    };
    const fixture = mount({ tasks: [long] });
    const element = root(fixture);
    await user.click(main(card(element, "Migrate users table")));
    fixture.detectChanges();
    expect(element.textContent).not.toContain("One");
    expect(element.textContent).not.toContain("Two");
    expect(element.textContent).toContain("Three");
    expect(element.textContent).toContain("Six");
    expect(element.querySelector(".ui-aic__steps li:last-child")?.getAttribute("data-last")).toBe(
      "",
    );
  });

  it("fills an empty lane with the default note", () => {
    const fixture = mount({ tasks: [tasks[0]!] });
    const empties = root(fixture).querySelectorAll(".ui-aic__empty");
    expect(empties).toHaveLength(2);
    expect([...empties].filter((node) => node.textContent?.trim() === "Nothing here")).toHaveLength(
      2,
    );
  });

  it("renders only the requested lanes", () => {
    const fixture = mount({ lanes: ["running"] });
    const element = root(fixture);
    expect(element.querySelector(".ui-aic__lane[aria-label='Needs you']")).toBeNull();
    expect(element.querySelector(".ui-aic__lane[aria-label='Running']")).not.toBeNull();
    expect(element.querySelector(".ui-aic__lane[aria-label='Done']")).toBeNull();
  });

  it("dims every card except the highlighted one", () => {
    const element = root(mount({ highlight: "migrate" }));
    expect(element.querySelector("[data-id='migrate']")?.hasAttribute("data-faded")).toBe(false);
    expect(element.querySelector("[data-id='crm']")?.hasAttribute("data-faded")).toBe(true);
    expect(element.querySelector("[data-id='digest']")?.hasAttribute("data-faded")).toBe(true);
  });

  it("hides the layout switch when the view is controlled without a handler", () => {
    const element = root(mount({ view: "list" }));
    expect(element.querySelector(".ui-aic")?.getAttribute("data-view")).toBe("list");
    expect(element.querySelector(".ui-aic__views")).toBeNull();
  });

  it("shows a bare Done when a finished card has no elapsed time", () => {
    const fixture = mount({ tasks: [{ ...tasks[2]!, elapsed: undefined }] });
    const element = root(fixture);
    const target = element.querySelector<HTMLElement>("[data-id='digest']");
    expect(target?.textContent).toContain("Done");
    expect(target?.textContent).not.toContain("Done in");
    expect(target?.querySelector(".ui-aic__state")?.getAttribute("data-bare")).toBe("");
  });

  it("compacts large source and tool counts but keeps the full number in the tooltip", () => {
    const fixture = mount({ tasks: [{ ...tasks[0]!, sources: 1312, tools: 42 }] });
    const element = root(fixture);
    const target = element.querySelector<HTMLElement>("[data-id='migrate']");
    expect(target?.textContent).toContain("1.3K");
    expect(target?.textContent).toContain("42");
    expect(target?.querySelector("[title='Sources read: 1,312']")).not.toBeNull();
    expect(target?.querySelector("[title='Tool calls: 42']")).not.toBeNull();
  });

  it("keeps duplicate ids apart and opens them independently", () => {
    const first = tasks[0]!;
    const second = { ...tasks[0]!, title: "Second task", description: undefined };
    const fixture = mount({ tasks: [first, second] });
    const element = root(fixture);
    const cards = element.querySelectorAll<HTMLElement>("[data-id='migrate']");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toContain("Migrate users table");
    expect(cards[1]!.textContent).toContain("Second task");

    click(main(cards[1]!));
    fixture.detectChanges();
    expect(main(cards[1]!).getAttribute("aria-expanded")).toBe("true");
    expect(main(cards[0]!).getAttribute("aria-expanded")).toBe("false");
  });

  it("says one task needs you with the singular verb", () => {
    const element = root(mount({ tasks: [tasks[0]!] }));
    expect(element.querySelector(".ui-aic__sr")?.textContent?.trim()).toBe(
      "1 needs you, 0 running",
    );
  });

  it("shows an open button for running and done tasks only when onOpen is given", async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    const fixture = mount({}, (component) => component.onOpen.subscribe(onOpen));
    const element = root(fixture);
    await user.click(main(card(element, "Weekly metrics digest")));
    fixture.detectChanges();
    await user.click(button(element, "Open"));
    expect(onOpen).toHaveBeenCalledWith(tasks[2]);
  });

  it("omits the open button without an onOpen handler", () => {
    const element = root(mount());
    expect(
      [...element.querySelectorAll("button")].some((node) => node.textContent?.trim() === "Open"),
    ).toBe(false);
  });

  it("switches to the list layout", async () => {
    const onViewChange = vi.fn();
    const user = userEvent.setup();
    const fixture = mount({}, (component) => component.onViewChange.subscribe(onViewChange));
    const element = root(fixture);
    await user.click(button(element, "List"));
    fixture.detectChanges();
    expect(onViewChange).toHaveBeenCalledWith("list");
    expect(element.querySelector(".ui-aic")?.getAttribute("data-view")).toBe("list");
  });

  it("marks empty lanes and the last step of a timeline", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      tasks: [tasks[0]!, { ...tasks[0]!, id: "migrate-2", title: "Second task" }],
    });
    const element = root(fixture);
    expect(element.querySelectorAll(".ui-aic__empty")).toHaveLength(2);

    await user.click(main(card(element, "Migrate users table")));
    fixture.detectChanges();
    const last = element.querySelector("[data-id='migrate'] .ui-aic__steps li:last-child");
    expect(last?.getAttribute("data-last")).toBe("");
  });

  it("marks a failed state as bare and a clocked state as not", () => {
    const element = root(mount());
    const failed = element.querySelector("[data-id='crm'] .ui-aic__state");
    expect(failed?.getAttribute("data-bare")).toBe("");
  });
});
