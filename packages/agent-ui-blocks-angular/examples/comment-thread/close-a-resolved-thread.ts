import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AssistantAvatar, CommentThread } from "@danzatsu/agent-ui-blocks-angular/comment-thread";
import type { ThreadAuthor, ThreadMessage } from "@danzatsu/agent-ui-blocks-angular/comment-thread";

const avatar = (initials: string, from: string, to: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="24" height="24" fill="url(#g)"/><text x="12" y="16" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="rgba(255,255,255,0.95)">${initials}</text></svg>`,
  )}`;

const LENA = avatar("LL", "#5b9dff", "#2f6bff");

const MESSAGES: ThreadMessage[] = [
  {
    id: "m1",
    author: { name: "Lena Lindqvist", avatar: LENA },
    createdAt: Date.now() - 8 * 60_000,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "m2",
    author: { name: "Atlas", assistant: true, avatar: AssistantAvatar },
    createdAt: Date.now() - 6 * 60_000,
    text: "",
    status: "Edit completed",
    details: ["Renamed 12 mentions in 3 sections", "Left the legal pages untouched"],
  },
  {
    id: "m3",
    author: { name: "Lena Lindqvist", avatar: LENA },
    createdAt: Date.now() - 2 * 60_000,
    text: "Looks right, thanks — resolving this one.",
  },
];

@Component({
  selector: "dz-example",
  imports: [CommentThread],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 560px">
      @if (open()) {
        <dz-comment-thread
          title="Comment"
          [messages]="messages"
          [currentUser]="currentUser"
          [assistant]="assistant"
          [onClose]="close"
        />
      } @else {
        <p>Thread closed.</p>
      }
      @if (!open()) {
        <button type="button" (click)="open.set(true)" style="width: fit-content">
          Reopen thread
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly messages = MESSAGES;
  protected readonly currentUser: ThreadAuthor = { name: "Lena Lindqvist", avatar: LENA };
  protected readonly assistant: ThreadAuthor = { name: "Atlas", assistant: true };
  protected readonly open = signal(true);
  protected readonly close = (): void => this.open.set(false);
}
