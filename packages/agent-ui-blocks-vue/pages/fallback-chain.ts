import { defineComponent, h, shallowRef, watch } from "vue";
import { FallbackChain, type FallbackAttempt } from "@danzatsu/agent-ui-blocks-vue/fallback-chain";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const AnthropicLogo_INNER = [
  '<path d="M6.763 10.036c0 .296.032.535.088.71.064.176.144.368.256.576.04.063.056.127.056.183 0 .08-.048.16-.152.24l-.503.335a.383.383 0 0 1-.208.072c-.08 0-.16-.04-.239-.112a2.47 2.47 0 0 1-.287-.375 6.18 6.18 0 0 1-.248-.471c-.622.734-1.405',
  " 1.101-2.347 1.101-.67 0-1.205-.191-1.596-.574-.391-.384-.59-.894-.59-1.533 0-.678.239-1.23.726-1.644.487-.415 1.133-.623 1.955-.623.272 0 .551.024.846.064.296.04.6.104.918.176v-.583c0-.607-.127-1.03-.375-1.277-.255-.248-.686-.367-1.3-.367-",
  ".28 0-.568.031-.863.103-.295.072-.583.16-.862.272a2.287 2.287 0 0 1-.28.104.488.488 0 0 1-.127.023c-.112 0-.168-.08-.168-.247v-.391c0-.128.016-.224.056-.28a.597.597 0 0 1 .224-.167c.279-.144.614-.264 1.005-.36a4.84 4.84 0 0 1 1.246-.151c.95",
  " 0 1.644.216 2.091.647.439.43.662 1.085.662 1.963v2.586zm-3.24 1.214c.263 0 .534-.048.822-.144.287-.096.543-.271.758-.51.128-.152.224-.32.272-.512.047-.191.08-.423.08-.694v-.335a6.66 6.66 0 0 0-.735-.136 6.02 6.02 0 0 0-.75-.048c-.535 0-.92",
  "6.104-1.19.32-.263.215-.39.518-.39.917 0 .375.095.655.295.846.191.2.47.296.838.296zm6.41.862c-.144 0-.24-.024-.304-.08-.064-.048-.12-.16-.168-.311L7.586 5.55a1.398 1.398 0 0 1-.072-.32c0-.128.064-.2.191-.2h.783c.151 0 .255.025.31.08.065.048",
  ".113.16.16.312l1.342 5.284 1.245-5.284c.04-.16.088-.264.151-.312a.549.549 0 0 1 .32-.08h.638c.152 0 .256.025.32.08.063.048.12.16.151.312l1.261 5.348 1.381-5.348c.048-.16.104-.264.16-.312a.52.52 0 0 1 .311-.08h.743c.127 0 .2.065.2.2 0 .04-.0",
  "09.08-.017.128a1.137 1.137 0 0 1-.056.2l-1.923 6.17c-.048.16-.104.263-.168.311a.51.51 0 0 1-.303.08h-.687c-.151 0-.255-.024-.32-.08-.063-.056-.119-.16-.15-.32l-1.238-5.148-1.23 5.14c-.04.16-.087.264-.15.32-.065.056-.177.08-.32.08zm10.256.21",
  "5c-.415 0-.83-.048-1.229-.143-.399-.096-.71-.2-.918-.32-.128-.071-.215-.151-.247-.223a.563.563 0 0 1-.048-.224v-.407c0-.167.064-.247.183-.247.048 0 .096.008.144.024.048.016.12.048.2.08.271.12.566.215.878.279.319.064.63.096.95.096.502 0 .894",
  "-.088 1.165-.264a.86.86 0 0 0 .415-.758.777.777 0 0 0-.215-.559c-.144-.151-.416-.287-.807-.415l-1.157-.36c-.583-.183-1.014-.454-1.277-.813a1.902 1.902 0 0 1-.4-1.158c0-.335.073-.63.216-.886.144-.255.335-.479.575-.654.24-.184.51-.32.83-.415.",
  "32-.096.655-.136 1.006-.136.175 0 .359.008.535.032.183.024.35.056.518.088.16.04.312.08.455.127.144.048.256.096.336.144a.69.69 0 0 1 .24.2.43.43 0 0 1 .071.263v.375c0 .168-.064.256-.184.256a.83.83 0 0 1-.303-.096 3.652 3.652 0 0 0-1.532-.311",
  "c-.455 0-.815.071-1.062.223-.248.152-.375.383-.375.71 0 .224.08.416.24.567.159.152.454.304.877.44l1.134.358c.574.184.99.44 1.237.767.247.327.367.702.367 1.117 0 .343-.072.655-.207.926-.144.272-.336.511-.583.703-.248.2-.543.343-.886.447-.36.",
  "111-.734.167-1.142.167zM21.698 16.207c-2.626 1.94-6.442 2.969-9.722 2.969-4.598 0-8.74-1.7-11.87-4.526-.247-.223-.024-.527.272-.351 3.384 1.963 7.559 3.153 11.877 3.153 2.914 0 6.114-.607 9.06-1.852.439-.2.814.287.383.607zM22.792 14.961c-.3",
  '36-.43-2.22-.207-3.074-.103-.255.032-.295-.192-.063-.36 1.5-1.053 3.967-.75 4.254-.399.287.36-.08 2.826-1.485 4.007-.215.184-.423.088-.327-.151.32-.79 1.03-2.57.695-2.994z"></path>',
].join("");

const AnthropicLogo = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true",
    innerHTML: AnthropicLogo_INNER,
  });

const MicrosoftLogo_INNER = [
  '<path fill="#F25022" d="M1 1h10.5v10.5H1z"></path>\n    <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z"></path>\n    <path fill="#00A4EF" d="M1 12.5h10.5V23H1z"></path>\n    <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z"></path>',
].join("");

const MicrosoftLogo = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", innerHTML: MicrosoftLogo_INNER });

const GoogleLogo_INNER = [
  '<path\n      fill="#4285F4"\n      d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81Z"\n    ></path>\n    <path\n      fill="#34A853"\n      d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.8',
  '7-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24Z"\n    ></path>\n    <path fill="#FBBC05" d="M5.27 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z"></path>\n    <path\n      fill="#EA4335"\n      ',
  'd="M12 4.75c1.76 0 3.34.6 4.59 1.8l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z"\n    ></path>',
].join("");

const GoogleLogo = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", innerHTML: GoogleLogo_INNER });

const XaiLogo_INNER = [
  '<path d="M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 ',
  '25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436"></path>\n    <path d="M10.5867 22.5312C',
  "6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.5862",
  '8 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534"></path>',
].join("");

const XaiLogo = () =>
  h("svg", {
    viewBox: "0 0 33.4 32",
    fill: "currentColor",
    "aria-hidden": "true",
    innerHTML: XaiLogo_INNER,
  });

const HubspotLogo_INNER = [
  '<path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.0',
  "12.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036",
  '-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"></path>',
].join("");

const HubspotLogo = () =>
  h("svg", {
    viewBox: "0 0 24 24",
    fill: "#FF7A59",
    "aria-hidden": "true",
    innerHTML: HubspotLogo_INNER,
  });

const SlackLogo_INNER = [
  '<g transform="translate(0 0)">\n      <path\n        d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"\n        fill="#36C5F0"\n    ',
  '  ></path>\n      <path\n        d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"\n       ',
  ' fill="#36C5F0"\n      ></path>\n    </g>\n    <g transform="translate(26.28 0)">\n      <path\n        d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 1',
  '8.3636 23.5984H13.1244V18.3592Z"\n        fill="#2EB67D"\n      ></path>\n      <path\n        d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2',
  '.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"\n        fill="#2EB67D"\n      ></path>\n    </g>\n    <g transform="translate(0 26.28)">\n      <path\n        d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.478',
  '4C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"\n        fill="#E01E5A"\n      ></path>\n      <path\n        d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.',
  '3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"\n        fill="#E01E5A"\n      ></path>\n    </g>\n    <g transform="translate(26.28 26.28)">\n      <path\n        d="M5.23927 13.1157C',
  '8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"\n        fill="#ECB22E"\n      ></path>\n      <path\n        d="M5.23927 10',
  '.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"\n        fill="#ECB22E"\n      ></pat',
  "h>\n    </g>",
].join("");

const SlackLogo = () =>
  h("svg", {
    viewBox: "0 0 49.883 49.877",
    fill: "none",
    "aria-hidden": "true",
    innerHTML: SlackLogo_INNER,
  });

interface Control {
  id: string;
  model: string;
  provider: string;
  region: string;
  logo: unknown;
  providerLogo: unknown;
  price: string;
  after: { label: string; value: string }[];
  end?: number;
  ends?: "failed" | "answered";
  spend: number;
  reason?: string;
  note?: string;
}

const CHAIN: Control[] = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    logo: h(ModelMark, { vendor: "claude" }),
    providerLogo: AnthropicLogo(),
    price: "$5 / $25 per 1M",
    after: [{ label: "Code", value: "429 · Too many requests" }],
    end: 1.6,
    ends: "failed",
    spend: 0,
    reason: "Rate limited · 429",
  },
  {
    id: "gpt",
    model: "GPT-6 Sol",
    provider: "Azure OpenAI",
    region: "Sweden Central",
    logo: h(ModelMark, { vendor: "openai" }),
    providerLogo: MicrosoftLogo(),
    price: "$1.25 / $10 per 1M",
    after: [{ label: "Tokens", value: "1,284 in · 0 out" }],
    end: 6.6,
    ends: "failed",
    spend: 0.0006,
    reason: "Timed out",
  },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    region: "europe-west4",
    logo: h(ModelMark, { vendor: "gemini" }),
    providerLogo: GoogleLogo(),
    price: "$1.25 / $5 per 1M",
    after: [{ label: "Tokens", value: "1,284 in · 412 out" }],
    end: 8.5,
    ends: "answered",
    spend: 0.0021,
    note: "412 tokens",
  },
  {
    id: "grok",
    model: "Grok 4",
    provider: "xAI",
    region: "us-west",
    logo: h(ModelMark, { vendor: "grok" }),
    providerLogo: XaiLogo(),
    price: "$3 / $15 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "deepseek",
    model: "DeepSeek V4",
    provider: "DeepSeek Cloud",
    region: "us-east-2",
    logo: h(ModelMark, { vendor: "deepseek" }),
    providerLogo: h(ModelMark, { vendor: "deepseek" }),
    price: "$0.7 / $2.2 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "qwen",
    model: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    region: "cn-hangzhou",
    logo: h(ModelMark, { vendor: "qwen" }),
    providerLogo: h(ModelMark, { vendor: "qwen" }),
    price: "$0.6 / $2 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "kimi",
    model: "Kimi K3",
    provider: "Moonshot Cloud",
    region: "ap-southeast",
    logo: h(ModelMark, { vendor: "kimi" }),
    providerLogo: h(ModelMark, { vendor: "kimi" }),
    price: "$0.9 / $3 per 1M",
    after: [],
    spend: 0,
  },
];

const LEAD = 800;
const LOOP = 13_000;
const TIMEOUT = 5000;

function attemptsAt(elapsed: number): FallbackAttempt[] {
  const o = (elapsed - LEAD) / 1000;
  let at = 0;
  let mode: "go" | "wait" | "skip" = o < 0 ? "wait" : "go";
  return CHAIN.map((item) => {
    const base: FallbackAttempt = {
      id: item.id,
      model: item.model,
      provider: item.provider,
      providerLogo: item.providerLogo as FallbackAttempt["providerLogo"],
      region: item.region,
      logo: item.logo as FallbackAttempt["logo"],
      status: "waiting",
      timeout: TIMEOUT,
      details: [{ label: "Price", value: item.price }],
    };
    if (mode === "skip") return Object.assign({}, base, { status: "skipped" });
    if (mode === "wait") return base;
    const from = at;
    const end = item.end;
    if (end === undefined || o < end) {
      mode = "wait";
      const progress = end === undefined ? 0 : Math.max(0, (o - from) / (end - from));
      return Object.assign({}, base, {
        status: "trying",
        startedAt: LEAD + from * 1000,
        cost: item.spend * progress,
      });
    }
    at = end;
    if (item.ends === "answered") mode = "skip";
    return Object.assign({}, base, {
      status: item.ends ?? "failed",
      duration: (end - from) * 1000,
      cost: item.spend,
      details: [...item.after, ...(base.details ?? [])],
      note: item.note,
      reason: item.reason,
    });
  });
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const elapsed = shallowRef(0);
    const stopped = shallowRef(false);

    watch(
      stopped,
      (value, _previous, onCleanup) => {
        if (value || bare) return;
        const id = window.setInterval(() => {
          elapsed.value = elapsed.value >= LOOP ? 0 : elapsed.value + 100;
        }, 100);
        onCleanup(() => window.clearInterval(id));
      },
      { immediate: true },
    );

    return () =>
      h(
        "div",
        {
          onPointerdownCapture: () => {
            stopped.value = true;
          },
          onKeydownCapture: () => {
            stopped.value = true;
          },
        },
        [
          h(FallbackChain, {
            attempts: attemptsAt(elapsed.value),
            title: "Summarize support ticket",
            route: "openrouter/auto",
            request: {
              name: "HubSpot · Ticket #4821",
              logo: HubspotLogo(),
              text: "Summarize this ticket for the on-call engineer: what broke, who’s affected and what the customer already tried.",
              details: [
                { label: "Input", value: "1,284 tokens" },
                { label: "Order", value: "Cheapest first, 5s each" },
              ],
            },
            response: {
              name: "Slack · #support-escalations",
              logo: SlackLogo(),
              text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected. The customer cleared caches and retried; the logs point to the new 3-D Secure step.",
              details: [{ label: "Output", value: "412 tokens" }],
            },
            now: elapsed.value,
          }),
        ],
      );
  },
});
