import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";
import type { SafeHtml } from "@angular/platform-browser";
import { MODEL_MARK_DATA } from "@danzatsu/agent-ui-core/lib/model-marks-data";

export type ModelVendor =
  | "claude"
  | "openai"
  | "gemini"
  | "grok"
  | "deepseek"
  | "qwen"
  | "kimi"
  | "llama"
  | "mistral"
  | "glm";

const geminiBody = (id: string): string =>
  `<defs><linearGradient id="${id}" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#1C7DFF"/><stop offset="0.52" stop-color="#1C69FF"/><stop offset="1" stop-color="#B04DFF"/></linearGradient></defs><path fill="url(#${id})" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81" />`;

const grokBody =
  '<path d="M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436" /><path d="M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534" />';

let nextId = 0;

/** A vendor mark shared by every surface that names a model. Sized by its parent CSS. */
@Component({
  selector: "dz-model-mark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (mark(); as drawn) {
      <svg
        [attr.viewBox]="'0 0 ' + drawn.width + ' ' + drawn.height"
        [attr.width]="size() ?? null"
        [attr.height]="size() ?? null"
        fill="currentColor"
        aria-hidden="true"
        [innerHTML]="trustedBody()"
      ></svg>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelMark {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly id = `dz-mm-gemini-${nextId++}`;

  readonly vendor = input.required<ModelVendor>();
  readonly size = input<number>();

  protected readonly mark = computed(() => {
    const vendor = this.vendor();
    if (vendor === "gemini") return { width: 24, height: 24, body: geminiBody(this.id) };
    if (vendor === "grok") return { width: 33.4, height: 32, body: grokBody };
    return MODEL_MARK_DATA[vendor];
  });
  protected readonly trustedBody = computed<SafeHtml>(() => {
    const mark = this.mark();
    return mark ? this.sanitizer.bypassSecurityTrustHtml(mark.body) : "";
  });
}
