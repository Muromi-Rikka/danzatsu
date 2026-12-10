import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { RootCauseTree } from "@danzatsu/agent-ui-blocks-angular/root-cause-tree";
import type { Cause, CauseStatus } from "@danzatsu/agent-ui-blocks-angular/root-cause-tree";

@Component({
  selector: "dz-example",
  imports: [RootCauseTree],
  template: `
    <dz-root-cause-tree [failure]="failure()" />

    <ng-template #terminalIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2.5" y="3.5" width="19" height="17" rx="4" stroke="currentColor" strokeWidth="2" />
        <path
          d="M7 9.5l3 2.5-3 2.5M12.5 15H17"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </ng-template>

    <ng-template #cardIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="2" />
        <path d="M3 10h18M7 15h4" stroke="currentColor" strokeWidth="2" />
      </svg>
    </ng-template>

    <ng-template #codeIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 6 4 12l5 6M15 6l5 6-5 6"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </ng-template>

    <ng-template #dbIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="8" ry="3" stroke="currentColor" strokeWidth="2" />
        <path d="M20 5v14c0 1.7-3.6 3-8 3s-8-1.3-8-3V5" stroke="currentColor" strokeWidth="2" />
        <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" stroke="currentColor" strokeWidth="2" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly terminalIcon = viewChild<TemplateRef<unknown>>("terminalIcon");
  private readonly cardIcon = viewChild<TemplateRef<unknown>>("cardIcon");
  private readonly codeIcon = viewChild<TemplateRef<unknown>>("codeIcon");
  private readonly dbIcon = viewChild<TemplateRef<unknown>>("dbIcon");

  private readonly step = signal(0);
  protected readonly failure = computed<Cause>(() => this.treeAt(this.step()));

  constructor() {
    const timer = window.setInterval(() => {
      this.step.update((current) => (current >= 15 ? 0 : current + 1));
    }, 900);
    inject(DestroyRef).onDestroy(() => window.clearInterval(timer));
  }

  private base(): Cause {
    return {
      id: "failure",
      title: "Checkout tests failing",
      detail: "4 of 12",
      icon: this.terminalIcon(),
      files: ["tests/checkout.test.ts"],
      children: [
        {
          id: "coupon",
          title: "Coupon ignored",
          gate: "and",
          icon: this.cardIcon(),
          files: ["app/checkout/coupon.ts", "app/cart/total.ts"],
          result: "Both halves are true – the discount goes out wrong and the cart throws it away.",
          children: [
            {
              id: "percent",
              title: "Sent as amount",
              icon: this.cardIcon(),
              files: ["app/checkout/coupon.ts"],
              result:
                "The coupon goes out as 20 – the card network reads that as $20 off, not 20 %.",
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
              icon: this.codeIcon(),
              files: ["app/cart/total.ts", "app/cart/use-cart.ts"],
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
          icon: this.cardIcon(),
          files: ["logs/stripe.log"],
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
          icon: this.dbIcon(),
          files: ["fixtures/prices.json"],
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

  private treeAt(step: number): Cause {
    const marks = new Map<string, { status: CauseStatus; at: number }>();
    for (const mark of MARKS) {
      if (mark.at <= step) marks.set(mark.id, { status: mark.status, at: mark.at });
    }
    const decorate = (cause: Cause): Cause => {
      const mark = marks.get(cause.id);
      const resolved = mark !== undefined && mark.status !== "checking";
      return {
        ...cause,
        status: mark?.status ?? "open",
        at: mark && resolved ? 160_000 + mark.at * 4_000 : undefined,
        result: resolved ? cause.result : undefined,
        evidence: resolved ? cause.evidence : undefined,
        children: cause.children?.map(decorate),
      };
    };
    return decorate(this.base());
  }
}

const MARKS: readonly { at: number; id: string; status: CauseStatus }[] = [
  { at: 2, id: "stripe", status: "checking" },
  { at: 4, id: "stripe", status: "ruled-out" },
  { at: 5, id: "fixtures", status: "checking" },
  { at: 7, id: "fixtures", status: "ruled-out" },
  { at: 8, id: "coupon", status: "checking" },
  { at: 9, id: "percent", status: "checking" },
  { at: 11, id: "percent", status: "confirmed" },
  { at: 12, id: "recompute", status: "checking" },
  { at: 14, id: "recompute", status: "confirmed" },
  { at: 14, id: "coupon", status: "confirmed" },
];
