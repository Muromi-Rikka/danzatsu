import { For, Show, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  ToolCallCard,
  ToolCallGroup,
  type ToolCallStatus,
} from "@danzatsu/agent-ui-blocks-solid/tool-call-card";

// The demo: one chat turn where the agent searches, hits a timeout, retries,
// then reads the deal list – then the group folds and the story starts over.

type Call = {
  status: ToolCallStatus;
  summary: string;
  error?: string;
};

type Story = { search: Call; fetch?: Call; crm?: Call; open: boolean };

// From the live demo: search 1.5s, a failed fetch after 1.2s, a 1.6s pause before the
// retry, the retry 1.1s, the deal query 1.3s, 1.3s before the group folds, 3.7s before it starts over.
const TIMING = {
  search: 1500,
  fetch: 1200,
  hold: 1600,
  attempt: 1100,
  crm: 1300,
  fold: 1300,
  pause: 3700,
};

const SEARCH_ARGS = { query: "CRM pricing 2026 small sales team", max_results: 5 };
const SEARCH_RESULT = {
  results: [
    {
      title: "HubSpot Sales Hub pricing",
      url: "https://www.hubspot.com/pricing/sales",
      price_per_seat: 90,
    },
    {
      title: "Pipedrive plans and pricing",
      url: "https://www.pipedrive.com/en/pricing",
      price_per_seat: 49,
    },
    { title: "Attio pricing", url: "https://attio.com/pricing", price_per_seat: 59 },
    {
      title: "Salesforce Starter Suite",
      url: "https://www.salesforce.com/sales/pricing",
      price_per_seat: 25,
    },
    { title: "Close CRM pricing", url: "https://www.close.com/pricing", price_per_seat: 49 },
  ],
  total: 5,
  cached: false,
};

const FETCH_ARGS = { url: "https://www.hubspot.com/pricing/sales", timeout_ms: 8000 };
const FETCH_RESULT = { status: 200, title: "Sales Hub Pricing", words: 2140 };
const FETCH_ERROR = "Request timed out after 8s – hubspot.com didn't respond.";

const CRM_ARGS = { stage: "negotiation", owner: "me", limit: 10 };
const CRM_RESULT = {
  count: 4,
  deals: [
    { name: "Northwind", value: 18_400 },
    { name: "Globex", value: 9_600 },
  ],
};

const SEARCH_RUNNING = "Searching the web for 'CRM pricing 2026'";
const SEARCH_DONE = "Searched the web for 'CRM pricing 2026'";
const FETCH_RUNNING = "Reading hubspot.com/pricing";
const FETCH_DONE = "Read hubspot.com/pricing";
const CRM_RUNNING = "Looking up open deals";
const CRM_DONE = "Found 4 open deals in negotiation";

// No startedAt: the group counts from its own first running stretch, and each card
// measures from the moment it appears – the way the demo reports its times.

function makeStory(): Story {
  return { search: { status: "running", summary: SEARCH_RUNNING }, open: true };
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3 3" />
    </svg>
  );
}

function PageIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <path d="M4 2.75h5l3 3v7.5H4z" />
      <path d="M9 2.75v3h3M6 9h4M6 11h3" />
    </svg>
  );
}

function DealsIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <ellipse cx="8" cy="4" rx="4.75" ry="1.75" />
      <path d="M3.25 4v8c0 .97 2.13 1.75 4.75 1.75s4.75-.78 4.75-1.75V4M3.25 8c0 .97 2.13 1.75 4.75 1.75S12.75 8.97 12.75 8" />
    </svg>
  );
}

const stage: JSX.CSSProperties = {
  display: "grid",
  "grid-template-columns": "minmax(0, 460px)",
  "place-content": "start center",
  width: "100%",
  "padding-top": "56px",
};

const chat: JSX.CSSProperties = { display: "grid", gap: "18px", "min-width": "0" };

const you: JSX.CSSProperties = {
  "justify-self": "end",
  "max-width": "88%",
  margin: "0",
  padding: "10px 14px",
  "border-radius": "18px 18px 6px",
  background: "color-mix(in srgb, var(--gallery-ink) 6%, transparent)",
  color: "var(--gallery-ink)",
  "font-size": "14px",
  "line-height": "1.45",
};

export default function Page() {
  const [round, setRound] = createSignal(0);
  const [story, setStory] = createSignal<Story>(makeStory());
  let stopped = false;
  let timers: number[] = [];
  let retry: () => void = () => {};

  const clearTimers = () => {
    for (const timer of timers) window.clearTimeout(timer);
    timers = [];
  };

  const stop = () => {
    stopped = true;
    clearTimers();
  };

  const later = (todo: () => void, ms: number) => {
    timers.push(window.setTimeout(todo, ms));
  };

  onSettled(() => {
    if (stopped) return undefined;

    // One round: the three calls, then the fold and a pause before it starts itself again
    const startRound = () => {
      clearTimers();
      let elapsed = 0;
      const at = (ms: number, todo: () => void) => {
        elapsed += ms;
        later(todo, elapsed);
      };

      // Retry runs the fetch again, then lands the deal query and folds the group
      const attempt = () => {
        setStory((current) => ({
          ...current,
          fetch: { status: "running", summary: FETCH_RUNNING },
        }));
        later(
          () =>
            setStory((current) => ({
              ...current,
              fetch: { status: "success", summary: FETCH_DONE },
              crm: { status: "running", summary: CRM_RUNNING },
            })),
          TIMING.attempt,
        );
        later(
          () =>
            setStory((current) => ({
              ...current,
              crm: { status: "success", summary: CRM_DONE },
            })),
          TIMING.attempt + TIMING.crm,
        );
        later(
          () => setStory((current) => ({ ...current, open: false })),
          TIMING.attempt + TIMING.crm + TIMING.fold,
        );
      };
      retry = attempt;

      at(TIMING.search, () =>
        setStory((current) => ({
          ...current,
          search: { ...current.search, status: "success", summary: SEARCH_DONE },
          fetch: { status: "running", summary: FETCH_RUNNING },
        })),
      );
      at(TIMING.fetch, () =>
        setStory((current) => ({
          ...current,
          fetch: { ...current.fetch!, status: "error", error: FETCH_ERROR },
        })),
      );
      at(TIMING.hold, attempt);
      at(TIMING.attempt + TIMING.crm + TIMING.fold + TIMING.pause, () => {
        setStory(makeStory());
        setRound((current) => current + 1);
        startRound();
      });
    };

    startRound();
    return clearTimers;
  });

  return (
    <div style={stage} onPointerDown={stop} onKeyDown={stop} onFocusIn={stop}>
      <div style={chat}>
        <p style={you}>Compare CRM pricing for our 10-person team and check open deals.</p>
        <For each={[round()]}>
          {() => (
            <ToolCallGroup
              open={story().open}
              onOpenChange={(open) => setStory((current) => ({ ...current, open }))}
            >
              <ToolCallCard
                name="search_web"
                status={story().search.status}
                summary={story().search.summary}
                icon={<SearchIcon />}
                args={SEARCH_ARGS}
                result={story().search.status === "success" ? SEARCH_RESULT : undefined}
              />
              <Show when={story().fetch}>
                {(fetch) => (
                  <ToolCallCard
                    name="fetch_page"
                    status={fetch().status}
                    summary={fetch().summary}
                    icon={<PageIcon />}
                    args={FETCH_ARGS}
                    result={fetch().status === "success" ? FETCH_RESULT : undefined}
                    error={fetch().error}
                    onRetry={() => {
                      stop();
                      retry();
                    }}
                  />
                )}
              </Show>
              <Show when={story().crm}>
                {(crm) => (
                  <ToolCallCard
                    name="crm.list_deals"
                    status={crm().status}
                    summary={crm().summary}
                    icon={<DealsIcon />}
                    args={CRM_ARGS}
                    result={crm().status === "success" ? CRM_RESULT : undefined}
                  />
                )}
              </Show>
            </ToolCallGroup>
          )}
        </For>
      </div>
    </div>
  );
}
