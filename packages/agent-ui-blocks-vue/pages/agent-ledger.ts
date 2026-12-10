import { defineComponent, h, onMounted, onScopeDispose, shallowRef, type VNode } from "vue";
import { AgentLedger, type RecordEntry } from "@danzatsu/agent-ui-blocks-vue/agent-ledger";

const SECOND = 1_000;
const CYCLE = 24;
const SCALE = 22;

const GITHUB_INNER =
  '<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>';

const GITHUB: VNode = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  innerHTML: GITHUB_INNER,
});

const VERCEL: VNode = h(
  "svg",
  { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" },
  [h("path", { d: "M24 22.525H0l12-21.05 12 21.05z" })],
);

const STRIPE_INNER =
  '<rect width="24" height="24" rx="6" fill="#635BFF"></rect>\n    <path\n      fill="#fff"\n      transform="translate(5 5) scale(0.5833)"\n      d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"\n    ></path>';

const STRIPE: VNode = h("svg", {
  viewBox: "0 0 24 24",
  "aria-hidden": "true",
  innerHTML: STRIPE_INNER,
});

const NOTION: VNode = h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
  h("rect", {
    width: "24",
    height: "24",
    rx: "4",
    fill: "#fff",
    stroke: "rgba(0,0,0,0.16)",
  }),
  h("path", {
    fill: "#191919",
    d: "M6 5.5v13h2.6l.9-9.2 5.2 9.2h3V5.5h-2.5l-1 8.6-4.8-8.6H6Z",
  }),
]);

const HUBSPOT: VNode = h(
  "svg",
  { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" },
  [
    h("circle", {
      cx: "17.5",
      cy: "6.5",
      r: "2.2",
      fill: "none",
      stroke: "#FF7A59",
      "stroke-width": "2",
    }),
    h("circle", {
      cx: "8",
      cy: "12",
      r: "2.6",
      fill: "none",
      stroke: "#FF7A59",
      "stroke-width": "2",
    }),
    h("circle", { cx: "17", cy: "17.5", r: "2", fill: "#FF7A59" }),
    h("path", {
      d: "M10.4 11.2 15.7 7.4M10.2 13.3 15.4 16.4",
      stroke: "#FF7A59",
      "stroke-width": "2",
    }),
  ],
);

const SLACK: VNode = h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
  h("rect", { x: "2", y: "10", width: "6", height: "4", rx: "2", fill: "#36C5F0" }),
  h("rect", { x: "10", y: "2", width: "4", height: "6", rx: "2", fill: "#36C5F0" }),
  h("rect", { x: "16", y: "10", width: "6", height: "4", rx: "2", fill: "#2EB67D" }),
  h("rect", { x: "10", y: "16", width: "4", height: "6", rx: "2", fill: "#2EB67D" }),
  h("rect", { x: "5", y: "3", width: "4", height: "6", rx: "2", fill: "#E01E5A" }),
  h("rect", { x: "14", y: "15", width: "6", height: "4", rx: "2", fill: "#ECB22E" }),
]);

interface Beat {
  t: number;
  entry: RecordEntry;
}

const ROWS: Beat[] = [
  {
    t: 0,
    entry: {
      id: "pr",
      action: "Merged PR #482",
      target: "Pricing page v2",
      system: "GitHub",
      icon: GITHUB,
      at: 0,
      change: ["pricing-v2", "main"],
    },
  },
  {
    t: 1.5,
    entry: {
      id: "deploy",
      action: "Deployed",
      target: "danzatsu.dev",
      system: "Vercel",
      icon: VERCEL,
      at: 0,
      change: ["#481", "#483 in production"],
      dependsOn: ["pr"],
    },
  },
  {
    t: 2.6,
    entry: {
      id: "price",
      action: "Changed price",
      target: "Pro plan",
      system: "Stripe",
      icon: STRIPE,
      at: 0,
      change: ["$29 / month", "$34 / month"],
    },
  },
  {
    t: 3.7,
    entry: {
      id: "coupon",
      action: "Created coupon",
      target: "LAUNCH20",
      system: "Stripe",
      icon: STRIPE,
      at: 0,
      detail: "20% off the first year · ends in 7 days",
    },
  },
  {
    t: 4.8,
    entry: {
      id: "faq",
      action: "Updated page",
      target: "Pricing FAQ",
      system: "Notion",
      icon: NOTION,
      at: 0,
      change: ["3 answers", "3 answers rewritten"],
    },
  },
  {
    t: 5.9,
    entry: {
      id: "deals",
      action: "Updated 212 deals",
      target: "Renewals in Q4",
      system: "HubSpot",
      icon: HUBSPOT,
      at: 0,
      change: ["$29 per seat", "$34 per seat"],
      dependsOn: ["price"],
    },
  },
  {
    t: 7,
    entry: {
      id: "post",
      action: "Posted in #launch",
      target: "New pricing is live",
      system: "Slack",
      icon: SLACK,
      at: 0,
      detail: "With a link to the pricing page",
      dependsOn: ["deploy"],
    },
  },
  {
    t: 8.1,
    entry: {
      id: "email",
      action: "Sent email",
      target: "3,812 customers",
      system: "HubSpot",
      icon: HUBSPOT,
      at: 0,
      detail: "New price and the code LAUNCH20",
      dependsOn: ["price", "coupon"],
      reversible: false,
    },
  },
];

const BARE: RecordEntry[] = [
  {
    id: "pr",
    action: "Merged PR #482",
    target: "Pricing page v2",
    system: "GitHub",
    icon: GITHUB,
    at: 0,
    change: ["pricing-v2", "main"],
  },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const base = Date.now();
    const elapsed = shallowRef(0.5);
    const reverted = shallowRef<string[]>([]);
    const frozen = shallowRef(false);
    const round = shallowRef(0);
    let stopped = false;
    let hovered = false;
    let clock = 0.5;
    let timer: number | undefined;

    onMounted(() => {
      if (bare) return;
      clock = 0;
      let last = performance.now();
      timer = window.setInterval(() => {
        const now = performance.now();
        const delta = (now - last) / SECOND;
        last = now;
        if (stopped || hovered) return;
        clock += delta;
        if (clock > CYCLE) {
          clock = 0;
          reverted.value = [];
          round.value += 1;
          elapsed.value = 0;
          return;
        }
        if (clock >= 12.2) {
          reverted.value = reverted.value.length > 0 ? reverted.value : ["price", "deals"];
        }
        elapsed.value = clock;
      }, 100);
    });

    onScopeDispose(() => {
      window.clearInterval(timer);
    });

    const stop = () => {
      stopped = true;
      frozen.value = true;
    };

    return () => {
      const now = base + (bare ? 0 : elapsed.value * SCALE * SECOND);

      const entries = bare
        ? BARE.map((entry) => Object.assign({}, entry, { at: base - 11 * SECOND }))
        : ROWS.filter((beat) => elapsed.value >= beat.t).map((beat) =>
            Object.assign({}, beat.entry, { at: base + beat.t * SCALE * SECOND }),
          );

      return h(
        "div",
        {
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onPointerenter: (event: PointerEvent) => {
            if (event.pointerType === "mouse") hovered = true;
          },
          onPointerleave: () => {
            hovered = false;
          },
        },
        [
          h(AgentLedger, {
            key: round.value,
            entries,
            agent: "Launch agent",
            now,
            reverted: reverted.value,
            focusEntry:
              !frozen.value && elapsed.value >= 10 && elapsed.value < 12.2 ? "price" : null,
            onUndo: (ids: string[]) => {
              stop();
              reverted.value = [
                ...reverted.value,
                ...ids.filter((id) => !reverted.value.includes(id)),
              ];
            },
            onRedo: (ids: string[]) => {
              stop();
              reverted.value = reverted.value.filter((id) => !ids.includes(id));
            },
          }),
        ],
      );
    };
  },
});
