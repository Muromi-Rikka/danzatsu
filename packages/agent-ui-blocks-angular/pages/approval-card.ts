import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { ApprovalCard } from "@danzatsu/agent-ui-blocks-angular/approval-card";
import type { ApprovalStatus } from "@danzatsu/agent-ui-blocks-angular/approval-card";

const RECIPIENTS = [
  { initial: "M", name: "Mia" },
  { initial: "J", name: "Jonas" },
  { initial: "S", name: "Sara" },
  { initial: "A", name: "Alex" },
];

const DETAILS = [
  { label: "Subject", value: "What's new in October" },
  { label: "Send", value: "Today, 9:00 AM" },
];

const APPROVE_DELAY = 700;
const RESET_DELAY = 3200;

@Component({
  selector: "dz-page",
  imports: [ApprovalCard],
  styles: [
    `
      :host {
        display: contents;
      }
      .ap-demo {
        --ap-demo-focus: #0060e2b3;
        grid-template-columns: minmax(0, 420px);
        place-content: center;
        width: 100%;
        font-family:
          Inter,
          ui-sans-serif,
          system-ui,
          -apple-system,
          Segoe UI,
          Roboto,
          sans-serif;
        display: grid;
      }
      .ap-demo .ap-demo__people {
        align-items: center;
        gap: 10px;
        min-width: 0;
        display: flex;
      }
      .ap-demo .ap-demo__avatars {
        flex: none;
        display: flex;
      }
      .ap-demo .ap-demo__avatar {
        color: #3d3d3d;
        letter-spacing: 0;
        border-radius: 50%;
        place-items: center;
        width: 24px;
        height: 24px;
        margin-left: -6px;
        font-size: 10.5px;
        font-weight: 600;
        display: grid;
        box-shadow: 0 0 0 2px #fafafa;
      }
      .ap-demo .ap-demo__avatar:first-child {
        margin-left: 0;
      }
      .ap-demo .ap-demo__avatar[data-i="0"] {
        background: #ede4f7;
      }
      .ap-demo .ap-demo__avatar[data-i="1"] {
        background: #e2eef7;
      }
      .ap-demo .ap-demo__avatar[data-i="2"] {
        background: #f6eadc;
      }
      .ap-demo .ap-demo__avatar[data-i="3"] {
        background: #e2f1e8;
      }
      .ap-demo .ap-demo__to {
        gap: 6px;
        min-width: 0;
        font-size: 13px;
        display: flex;
      }
      .ap-demo .ap-demo__names {
        color: #171717;
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
      }
      .ap-demo .ap-demo__more {
        color: #8a8a8a;
        flex: none;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo {
        --ap-demo-focus: #4d8dffcc;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__avatar {
        color: #ededed;
        box-shadow: 0 0 0 2px #1f1f22;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__avatar[data-i="0"] {
        background: #442b5a;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__avatar[data-i="1"] {
        background: #283f53;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__avatar[data-i="2"] {
        background: #503c26;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__avatar[data-i="3"] {
        background: #254d37;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__names {
        color: #ededed;
      }
      :where(.dark, [data-theme="dark"]) .ap-demo .ap-demo__more {
        color: #7c7c7c;
      }
    `,
  ],
  template: `
    <ng-template #mailIcon>
      <svg viewBox="0 0 24 24">
        <path d="M4 6.5h16v11H4z" />
        <path d="m4.5 7 7.5 6 7.5-6" />
      </svg>
    </ng-template>
    <ng-template #preview>
      <div class="ap-demo__people">
        <span class="ap-demo__avatars" aria-hidden="true">
          @for (person of recipients; track person.name; let index = $index) {
            <span class="ap-demo__avatar" [attr.data-i]="index">{{ person.initial }}</span>
          }
        </span>
        <span class="ap-demo__to">
          <span class="ap-demo__names">Mia, Jonas, Sara, Alex</span>
          <span class="ap-demo__more">+38 more</span>
        </span>
      </div>
    </ng-template>
    <div
      #root
      [attr.class]="bare ? null : 'ap-demo'"
      (pointerdown)="stop($event)"
      (keydown)="stop($event)"
    >
      <dz-approval-card
        title="Send campaign email"
        description="October product update · Newsletter"
        risk="medium"
        [icon]="mailIcon"
        [preview]="preview"
        [details]="details"
        actions="card"
        [status]="status()"
        [onApprove]="approve"
        (onDeny)="status.set('denied')"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly recipients = RECIPIENTS;
  protected readonly details = DETAILS;
  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly status = signal<ApprovalStatus>("pending");
  protected readonly round = signal(0);

  private readonly root = viewChild<ElementRef<HTMLElement>>("root");
  private readonly destroyRef = inject(DestroyRef);
  private readonly stopped = signal(false);
  private approveTimer: number | null = null;

  constructor() {
    effect((onCleanup) => {
      const status = this.status();
      const round = this.round();
      void round;
      this.root();
      if (this.bare || this.stopped()) return;
      if (status === "pending") {
        const press = window.setTimeout(() => {
          this.approveButton()?.setAttribute("data-pressed", "");
        }, 2800);
        const click = window.setTimeout(() => {
          const button = this.approveButton();
          button?.removeAttribute("data-pressed");
          button?.click();
        }, 3000);
        onCleanup(() => {
          window.clearTimeout(press);
          window.clearTimeout(click);
          this.approveButton()?.removeAttribute("data-pressed");
        });
      } else {
        const reset = window.setTimeout(() => {
          this.status.set("pending");
          this.round.update((value) => value + 1);
        }, RESET_DELAY);
        onCleanup(() => window.clearTimeout(reset));
      }
    });
    this.destroyRef.onDestroy(() => {
      if (this.approveTimer !== null) window.clearTimeout(this.approveTimer);
    });
  }

  protected readonly approve = (): Promise<void> => {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.approveTimer = window.setTimeout(() => {
      this.approveTimer = null;
      resolve();
    }, APPROVE_DELAY);
    return promise.then(() => this.status.set("approved"));
  };

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped.set(true);
    this.approveButton()?.removeAttribute("data-pressed");
  }

  private approveButton(): HTMLElement | null {
    return this.root()?.nativeElement.querySelector<HTMLElement>(".ui-apc__approve") ?? null;
  }
}
