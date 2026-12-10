import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import {
  Progress as UiProgress,
  ProgressIndicator as UiProgressIndicator,
  ProgressTrack as UiProgressTrack,
  ProgressValue as UiProgressValue,
} from "@ui-sdk/angular/progress";
import type { ProgressOptions } from "@ui-sdk/angular/progress";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/progress/progress.css";

export interface ProgressProps {
  /** Logs every state change with its reason to the console, in development builds. */
  debug?: boolean;
  /** The lowest value. */
  min?: number;
  /** The highest value. */
  max?: number;
  /** How the value reads, for screen readers and the Value part. */
  format?: ProgressOptions["format"];
  /** The locale the value is formatted in. */
  locale?: string;
  /** The text screen readers announce for the value. */
  getValueLabel?: ProgressOptions["getValueLabel"];
  /** How far the task has come, between `min` and `max`. Null means indeterminate. */
  value?: number | null;
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-progress",
  hostDirectives: [
    {
      directive: UiProgress,
      inputs: ["debug", "min", "max", "format", "locale", "getValueLabel", "value"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
      [attr.data-indeterminate]="indeterminateAttr()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Progress {
  readonly debug = input<boolean>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly format = input<ProgressOptions["format"]>();
  readonly locale = input<string>();
  readonly getValueLabel = input<ProgressOptions["getValueLabel"]>();
  readonly value = input<number | null>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-progress", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
  // The SDK marks its own host as indeterminate; the CSS keys off the
  // class-bearing element, so the inner root carries that mark too.
  protected readonly indeterminateAttr = computed(() => (this.value() == null ? "" : null));
}

export interface ProgressTrackProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-progress-track",
  imports: [UiProgressTrack],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiProgressTrack [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressTrack {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-progress__track", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface ProgressIndicatorProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-progress-indicator",
  imports: [UiProgressIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiProgressIndicator [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressIndicator {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-progress__indicator", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface ProgressValueProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-progress-value",
  imports: [UiProgressValue],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span uiProgressValue [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressValue {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-progress__value", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
