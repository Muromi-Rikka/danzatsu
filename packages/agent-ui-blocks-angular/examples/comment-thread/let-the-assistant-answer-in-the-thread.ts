import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AssistantAvatar, CommentThread } from "@danzatsu/agent-ui-blocks-angular/comment-thread";
import type { ThreadAuthor, ThreadMessage } from "@danzatsu/agent-ui-blocks-angular/comment-thread";

const avatar = (initials: string, from: string, to: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="24" height="24" fill="url(#g)"/><text x="12" y="16" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="rgba(255,255,255,0.95)">${initials}</text></svg>`,
  )}`;

const LENA = avatar("LL", "#5b9dff", "#2f6bff");
const MINUTE = 60_000;

const ME: ThreadAuthor = { name: "Lena Lindqvist", avatar: LENA };
const ASSISTANT: ThreadAuthor = { name: "Atlas", assistant: true };

const MESSAGES: ThreadMessage[] = [
  {
    id: "m1",
    author: { name: "Lena Lindqvist", avatar: LENA },
    createdAt: Date.now() - 3 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "m2",
    author: { name: "Atlas", assistant: true, avatar: AssistantAvatar },
    createdAt: Date.now() - MINUTE,
    text: "",
    status: "Edit completed",
    details: ["Renamed 12 mentions in 3 sections", "Left the legal pages untouched"],
  },
];

async function pause(delay: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, delay);
  await promise;
}

@Component({
  selector: "dz-example",
  imports: [CommentThread],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 560px">
      <dz-comment-thread
        title="Comment"
        [messages]="messages"
        [currentUser]="me"
        [assistant]="assistant"
        [onReply]="reply"
      />
      <p>
        @if (replies() === 0) {
          Mention @Atlas in a reply to see the assistant answer.
        } @else {
          {{ replies() }} assistant {{ replies() === 1 ? "reply" : "replies" }} so far.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly messages = MESSAGES;
  protected readonly me = ME;
  protected readonly assistant = ASSISTANT;
  protected readonly replies = signal(0);

  protected readonly reply = async (text: string): Promise<ThreadMessage | void> => {
    if (!text.includes("@Atlas")) return undefined;
    await pause(800);
    this.replies.update((value) => value + 1);
    return {
      id: `reply-${this.replies() + 1}`,
      author: { name: "Atlas", assistant: true, avatar: AssistantAvatar },
      createdAt: Date.now(),
      text: "On it – I am renaming every mention across the pricing page now.",
      status: "Edit completed",
      details: ["Renamed every mention", "Diff ready for review"],
    };
  };
}
