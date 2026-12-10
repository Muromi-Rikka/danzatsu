import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  inject,
  input,
  effect,
} from "@angular/core";
import { MODEL_MARK_DATA } from "@danzatsu/agent-ui-core/lib/model-marks-data";
import type { ModelVendor } from "../lib/model-marks";
import { POOL_MARKS } from "./agent-fleet-marks-data";
import type { PoolMarkData } from "./agent-fleet-marks-data";

// Brand marks and status glyphs for Agent Fleet. Status glyphs follow Hugeicons Free (MIT).

const HOST = ":where(:host) { display: contents; }";

const GEMINI_BODY = (id: string): string =>
  `<defs><linearGradient id="${id}" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#1C7DFF"/><stop offset="0.52" stop-color="#1C69FF"/><stop offset="1" stop-color="#B04DFF"/></linearGradient></defs><path fill="url(#${id})" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81" />`;

const VENDORS: Record<string, ModelVendor> = {
  claude: "claude",
  anthropic: "claude",
  openai: "openai",
  gpt: "openai",
  gemini: "gemini",
  deepseek: "deepseek",
  qwen: "qwen",
  alibaba: "qwen",
  kimi: "kimi",
  moonshot: "kimi",
  llama: "llama",
  meta: "llama",
  mistral: "mistral",
  glm: "glm",
  zhipu: "glm",
};

let markId = 0;

interface DrawnMark extends PoolMarkData {}

/** A brand mark for a tool name, drawn inside the consumer's own `<svg>`. */
@Directive({ selector: "svg[dzPoolMark]" })
export class PoolMark {
  private readonly element = inject<ElementRef<SVGSVGElement>>(ElementRef);
  private readonly gradientId = `dz-agf-gemini-${markId++}`;

  readonly name = input.required<string>({ alias: "dzPoolMark" });

  constructor() {
    effect(() => {
      const node = this.element.nativeElement;
      const mark = this.draw(this.name());
      if (!mark) {
        node.replaceChildren();
        node.removeAttribute("viewBox");
        node.removeAttribute("fill");
        node.style.color = "";
        return;
      }
      node.setAttribute("viewBox", mark.viewBox);
      node.setAttribute("fill", mark.fill ?? "currentColor");
      node.style.color = mark.color ?? "";
      node.innerHTML = mark.body;
    });
  }

  private draw(name: string): DrawnMark | null {
    const lower = name.toLowerCase();
    const vendor = VENDORS[lower];
    if (vendor) {
      if (vendor === "gemini") {
        return { viewBox: "0 0 24 24", fill: "currentColor", body: GEMINI_BODY(this.gradientId) };
      }
      const data = MODEL_MARK_DATA[vendor];
      if (!data) return null;
      return {
        viewBox: `0 0 ${data.width} ${data.height}`,
        fill: "currentColor",
        body: data.body,
      };
    }
    return POOL_MARKS[lower] ?? null;
  }
}

@Component({
  selector: "dz-fleet-spark",
  styles: [HOST],
  template: `
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      ></path>
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SparkIcon {}

export type PoolGlyphStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

@Component({
  selector: "dz-fleet-status",
  styles: [HOST],
  template: `
    @switch (status()) {
      @case ("running") {
        <svg
          class="ui-agfc__spin"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="8.5"
            stroke="currentColor"
            stroke-opacity="0.25"
            stroke-width="2.5"
          />
          <path
            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.5"
          />
        </svg>
      }
      @case ("done") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.4"
          />
        </svg>
      }
      @case ("waiting") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
            stroke="currentColor"
            stroke-width="2"
          />
          <path
            d="M12 7.5V12L14.5 14.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
          />
        </svg>
      }
      @case ("failed") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 4.6 21.2 19.6H2.8L12 4.6Z"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <path d="M12 10v3.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <circle cx="12" cy="16.6" r="1" fill="currentColor" />
        </svg>
      }
      @case ("queued") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            stroke-width="2"
            stroke-dasharray="3 3.2"
          />
        </svg>
      }
      @default {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" stroke-width="2" />
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusGlyph {
  readonly status = input.required<PoolGlyphStatus>();
}
