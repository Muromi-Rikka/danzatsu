import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  ToolCallCard,
  ToolCallGroup,
  type ToolCallStatus,
} from "@danzatsu/agent-ui-blocks-vue/tool-call-card";

type Call = {
  status: ToolCallStatus;
  summary: string;
  error?: string;
};

type Story = { search: Call; fetch?: Call; crm?: Call; open: boolean };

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

function makeStory(): Story {
  return { search: { status: "running", summary: SEARCH_RUNNING }, open: true };
}

const SearchIcon = () =>
  h("svg", { viewBox: "0 0 16 16" }, [
    h("circle", { cx: "7", cy: "7", r: "4.25" }),
    h("path", { d: "m10.25 10.25 3 3" }),
  ]);

const PageIcon = () =>
  h("svg", { viewBox: "0 0 16 16" }, [
    h("path", { d: "M4 2.75h5l3 3v7.5H4z" }),
    h("path", { d: "M9 2.75v3h3M6 9h4M6 11h3" }),
  ]);

const DealsIcon = () =>
  h("svg", { viewBox: "0 0 16 16" }, [
    h("ellipse", { cx: "8", cy: "4", rx: "4.75", ry: "1.75" }),
    h("path", {
      d: "M3.25 4v8c0 .97 2.13 1.75 4.75 1.75s4.75-.78 4.75-1.75V4M3.25 8c0 .97 2.13 1.75 4.75 1.75S12.75 8.97 12.75 8",
    }),
  ]);

const stage = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 460px)",
  placeContent: "start center",
  width: "100%",
  paddingTop: "56px",
};

const chat = { display: "grid", gap: "18px", minWidth: "0px" };

const you = {
  justifySelf: "end",
  maxWidth: "88%",
  margin: "0px",
  padding: "10px 14px",
  borderRadius: "18px 18px 6px",
  background: "color-mix(in srgb, var(--gallery-ink) 6%, transparent)",
  color: "var(--gallery-ink)",
  fontSize: "14px",
  lineHeight: "1.45",
};

export default defineComponent({
  name: "DzPage",
  setup() {
    const round = shallowRef(0);
    const story = shallowRef<Story>(makeStory());
    const timers: number[] = [];
    let retry: () => void = () => undefined;

    const clearTimers = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const stop = () => {
      clearTimers();
    };

    const later = (todo: () => void, ms: number) => {
      timers.push(window.setTimeout(todo, ms));
    };

    const startRound = () => {
      clearTimers();
      let elapsed = 0;
      const at = (ms: number, todo: () => void) => {
        elapsed += ms;
        later(todo, elapsed);
      };

      const attempt = () => {
        story.value = { ...story.value, fetch: { status: "running", summary: FETCH_RUNNING } };
        later(
          () =>
            (story.value = {
              ...story.value,
              fetch: { status: "success", summary: FETCH_DONE },
              crm: { status: "running", summary: CRM_RUNNING },
            }),
          TIMING.attempt,
        );
        later(
          () =>
            (story.value = {
              ...story.value,
              crm: { status: "success", summary: CRM_DONE },
            }),
          TIMING.attempt + TIMING.crm,
        );
        later(
          () => (story.value = { ...story.value, open: false }),
          TIMING.attempt + TIMING.crm + TIMING.fold,
        );
      };
      retry = attempt;

      at(TIMING.search, () => {
        story.value = {
          ...story.value,
          search: { status: "success", summary: SEARCH_DONE },
          fetch: { status: "running", summary: FETCH_RUNNING },
        };
      });
      at(TIMING.fetch, () => {
        story.value = {
          ...story.value,
          fetch: { ...story.value.fetch!, status: "error", error: FETCH_ERROR },
        };
      });
      at(TIMING.hold, attempt);
      at(TIMING.attempt + TIMING.crm + TIMING.fold + TIMING.pause, () => {
        story.value = makeStory();
        round.value = round.value + 1;
        startRound();
      });
    };

    startRound();
    onUnmounted(() => {
      clearTimers();
    });

    return () => {
      const running = story.value;
      return h(
        "div",
        { style: stage, onPointerdownCapture: stop, onKeydownCapture: stop, onFocusCapture: stop },
        [
          h("div", { style: chat }, [
            h(
              "p",
              { style: you },
              "Compare CRM pricing for our 10-person team and check open deals.",
            ),
            h(
              ToolCallGroup,
              {
                key: round.value,
                open: running.open,
                onOpenChange: (open: boolean) => (story.value = { ...story.value, open }),
              },
              {
                default: () => [
                  h(ToolCallCard, {
                    name: "search_web",
                    status: running.search.status,
                    summary: running.search.summary,
                    icon: h(SearchIcon),
                    args: SEARCH_ARGS,
                    result: running.search.status === "success" ? SEARCH_RESULT : undefined,
                  }),
                  running.fetch
                    ? h(ToolCallCard, {
                        name: "fetch_page",
                        status: running.fetch.status,
                        summary: running.fetch.summary,
                        icon: h(PageIcon),
                        args: FETCH_ARGS,
                        result: running.fetch.status === "success" ? FETCH_RESULT : undefined,
                        error: running.fetch.error,
                        onRetry: () => {
                          stop();
                          retry();
                        },
                      })
                    : null,
                  running.crm
                    ? h(ToolCallCard, {
                        name: "crm.list_deals",
                        status: running.crm.status,
                        summary: running.crm.summary,
                        icon: h(DealsIcon),
                        args: CRM_ARGS,
                        result: running.crm.status === "success" ? CRM_RESULT : undefined,
                      })
                    : null,
                ],
              },
            ),
          ]),
        ],
      );
    };
  },
});
