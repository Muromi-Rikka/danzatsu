import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AssistantAvatar, CommentThread } from "@danzatsu/agent-ui-blocks-angular/comment-thread";
import type { ThreadMessage } from "@danzatsu/agent-ui-blocks-angular/comment-thread";
import "../../../packages/site/src/pages/comment-thread.css";

const MINUTE = 60000;

/** A self-contained avatar so the demo never hits a 404 and never falls back to initials. */
const LENA_AVATAR =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5b9dff"/><stop offset="0.5" stop-color="#2f6bff"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><rect width="24" height="24" fill="url(#g)"/><circle cx="12" cy="9.6" r="3.6" fill="rgba(255,255,255,0.92)"/><path d="M4.8 21.6a7.2 7.2 0 0 1 14.4 0z" fill="rgba(255,255,255,0.92)"/></svg>`,
  );

const MESSAGES: ThreadMessage[] = [
  {
    id: "m1",
    author: { name: "Lena Lindqvist", avatar: LENA_AVATAR },
    createdAt: Date.now() - 3 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "m2",
    author: { name: "Atlas", assistant: true, avatar: AssistantAvatar },
    createdAt: Date.now() - MINUTE,
    text: "",
    status: "Edit completed",
    details: [
      "Renamed 12 mentions in 3 sections",
      "Kept “customer support” as it is",
      "Left the legal pages untouched",
    ],
  },
];

@Component({
  selector: "dz-page",
  imports: [CommentThread],
  template: `
    <div class="ctc-demo">
      <dz-comment-thread
        title="Comment"
        [messages]="messages"
        [currentUser]="currentUser"
        [assistant]="assistant"
        [onClose]="noop"
        [onReply]="reply"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly messages = MESSAGES;
  protected readonly currentUser = { name: "Lena Lindqvist", avatar: LENA_AVATAR };
  protected readonly assistant = { name: "Atlas", assistant: true };
  protected readonly noop = (): void => {};

  protected readonly reply = (): Promise<ThreadMessage> =>
    Promise.resolve({
      id: `m-${Date.now()}`,
      author: { name: "Atlas", assistant: true, avatar: AssistantAvatar },
      createdAt: Date.now(),
      text: "On it – renaming across the pricing page now.",
      status: "Edit completed",
      details: ["Renamed every mention", "Diff ready for review"],
    });
}
