import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/card/card.css";

export type CardSize = "default" | "sm";

export interface CardProps {
  size?: CardSize;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-card",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-size]="dataSize()" [attr.style]="styleText()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Card {
  readonly size = input<CardSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card", this.className()),
  );
  protected readonly dataSize = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CardPartProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-card-header",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardHeader {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__header", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-card-title",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardTitle {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__title", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-card-description",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardDescription {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__description", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-card-action",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardAction {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__action", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-card-content",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardContent {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-card-footer",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardFooter {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-card__footer", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
