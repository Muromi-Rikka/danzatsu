import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { Alert, AlertDescription, AlertTitle, type AlertVariant } from "./alert";

@Component({
  selector: "dz-alert-test",
  imports: [Alert, AlertTitle, AlertDescription],
  template: `
    <dz-alert [variant]="variant()" [unstyled]="unstyled()" [className]="className()">
      <dz-alert-title [unstyled]="unstyled()" [className]="titleClass()">Heads up</dz-alert-title>
      <dz-alert-description [unstyled]="unstyled()" [className]="descriptionClass()">
        Something changed.
      </dz-alert-description>
    </dz-alert>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly variant = input<AlertVariant>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly titleClass = input("");
  readonly descriptionClass = input("");
}

function render(): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("Alert", () => {
  it("renders a default alert with its parts", () => {
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    const alert = element.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.className).toBe("ui-alert");
    expect(alert.getAttribute("data-variant")).toBe("default");
    const title = element.querySelector(".ui-alert__title") as HTMLElement;
    const description = element.querySelector(".ui-alert__description") as HTMLElement;
    expect(title.textContent?.trim()).toBe("Heads up");
    expect(description.textContent?.trim()).toBe("Something changed.");
  });

  it("renders the destructive variant with the caller's class", () => {
    const fixture = render();
    fixture.componentRef.setInput("variant", "destructive");
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!;
    expect(alert.className).toBe("ui-alert own");
    expect(alert.getAttribute("data-variant")).toBe("destructive");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = render();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("titleClass", "own-title");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const alert = element.querySelector('[role="alert"]')!;
    expect(alert.className).toBe("own");
    expect(alert.hasAttribute("data-variant")).toBe(false);
    expect(element.querySelector(".own-title")?.className).toBe("own-title");
    expect(element.querySelector(".own-title")?.textContent?.trim()).toBe("Heads up");
  });

  it("keeps the default variant when the caller only sets a class", () => {
    const fixture = render();
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!;
    expect(alert.className).toBe("ui-alert own");
    expect(alert.getAttribute("data-variant")).toBe("default");
  });
});
