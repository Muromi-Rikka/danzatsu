import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CommentsPanel } from "@danzatsu/agent-ui-blocks-angular/comments-panel";
import type { PanelComment } from "@danzatsu/agent-ui-blocks-angular/comments-panel";

const avatar = (initials: string, from: string, to: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="24" height="24" fill="url(#g)"/><text x="12" y="16" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="rgba(255,255,255,0.95)">${initials}</text></svg>`,
  )}`;

const ago = (minutes: number): number => Date.now() - minutes * 60_000;

const COMMENTS: PanelComment[] = [
  {
    id: "1",
    author: { name: "Mara Lindqvist", avatar: avatar("ML", "#5b9dff", "#2f6bff") },
    createdAt: ago(2),
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "2",
    author: { name: "Jonas Weber", avatar: avatar("JW", "#8b5cf6", "#6d3bf0") },
    createdAt: ago(5),
    text: "Should we mention the launch discount in the hero too?",
  },
  {
    id: "3",
    author: { name: "Lena Hart", avatar: avatar("LH", "#5fc88a", "#2fa86a") },
    createdAt: ago(11),
    text: "The new illustrations look great on mobile.",
  },
  {
    id: "4",
    author: { name: "Theo Brandt", avatar: avatar("TB", "#e8b000", "#c98a00") },
    createdAt: ago(18),
    text: "/edit Shorten every FAQ answer to two sentences.",
  },
];

@Component({
  selector: "dz-example",
  imports: [CommentsPanel],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 420px">
      <dz-comments-panel
        [comments]="comments"
        [currentUser]="currentUser"
        [onRunEdit]="runEdit"
        (onAdd)="add($event)"
      />
      @if (added()) {
        <p>Saved to the page: “{{ added() }}”</p>
      } @else {
        <p>Run an /edit comment to watch it apply.</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly comments = COMMENTS;
  protected readonly currentUser = {
    name: "Noah Keller",
    avatar: avatar("NK", "#0190fe", "#0160e2"),
  };
  protected readonly added = signal<string | null>(null);

  protected readonly runEdit = async (): Promise<void> => {
    const { promise, resolve } = Promise.withResolvers<void>();
    window.setTimeout(resolve, 1100);
    await promise;
  };

  protected add(comment: PanelComment): void {
    this.added.set(comment.text);
  }
}
