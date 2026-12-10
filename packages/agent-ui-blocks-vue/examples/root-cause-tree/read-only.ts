import { defineComponent, h } from "vue";
import { RootCauseTree, type Cause } from "@danzatsu/agent-ui-blocks-vue/root-cause-tree";

function TerminalIcon() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("rect", {
      x: "2.5",
      y: "3.5",
      width: "19",
      height: "17",
      rx: "4",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M7 9.5l3 2.5-3 2.5M12.5 15H17",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
    }),
  ]);
}

function CardIcon() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("rect", {
      x: "3",
      y: "5",
      width: "18",
      height: "14",
      rx: "2.5",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", { d: "M3 10h18M7 15h4", stroke: "currentColor", "stroke-width": "2" }),
  ]);
}

function CodeIcon() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M9 6 4 12l5 6M15 6l5 6-5 6",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function DbIcon() {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("ellipse", {
      cx: "12",
      cy: "5",
      rx: "8",
      ry: "3",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M20 5v14c0 1.7-3.6 3-8 3s-8-1.3-8-3V5",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
  ]);
}

function tree(): Cause {
  return {
    id: "failure",
    title: "Checkout tests failing",
    detail: "4 of 12",
    icon: h(TerminalIcon),
    files: ["tests/checkout.test.ts"],
    status: "confirmed",
    children: [
      {
        id: "coupon",
        title: "Coupon ignored",
        gate: "and",
        icon: h(CardIcon),
        files: ["app/checkout/coupon.ts", "app/cart/total.ts"],
        status: "confirmed",
        at: 197_000,
        result: "Both halves are true – the discount goes out wrong and the cart throws it away.",
        children: [
          {
            id: "percent",
            title: "Sent as amount",
            icon: h(CardIcon),
            files: ["app/checkout/coupon.ts"],
            status: "confirmed",
            at: 189_000,
            result: "The coupon goes out as 20 – the card network reads that as $20 off, not 20 %.",
            evidence: {
              kind: "Diff",
              source: "app/checkout/coupon.ts",
              content:
                "- discounts: [{ coupon: code, amount_off: value }]\n+ discounts: [{ coupon: code, percent_off: value }]",
            },
          },
          {
            id: "recompute",
            title: "Cart drops it",
            icon: h(CodeIcon),
            files: ["app/cart/total.ts", "app/cart/use-cart.ts"],
            status: "confirmed",
            at: 197_000,
            result: "The cart recomputes its total after the coupon, so the discount is dropped.",
            evidence: {
              kind: "Log",
              source: "checkout.test.ts",
              content:
                "applyCoupon(LAUNCH20)   total 199.00 → 159.20\nupdateCart()            total 159.20 → 199.00\n✕ expected 159.20, received 199.00",
            },
          },
        ],
      },
      {
        id: "stripe",
        title: "Stripe errors",
        icon: h(CardIcon),
        files: ["logs/stripe.log"],
        status: "ruled-out",
        at: 173_000,
        result: "Every card-network call in the run came back fine – 14 of 14 with 200.",
        evidence: {
          kind: "Tool call",
          source: "stripe.logs.list",
          content: '{ "since": "14:02", "status": "error" }\n→ 0 results',
        },
      },
      {
        id: "fixtures",
        title: "Stale fixtures",
        icon: h(DbIcon),
        files: ["fixtures/prices.json"],
        status: "ruled-out",
        at: 181_000,
        result: "The fixtures were made this morning – every price ID still matches.",
        evidence: {
          kind: "Query",
          source: "fixtures/prices.json",
          content:
            "price_monthly   1900   ✓ in the database\nprice_yearly   18000   ✓ in the database",
        },
      },
    ],
  };
}

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(RootCauseTree, { failure: tree() });
  },
});
