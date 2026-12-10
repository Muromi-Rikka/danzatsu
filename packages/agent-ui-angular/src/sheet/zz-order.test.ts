import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";

@Component({
  selector: "plain-test",
  template: `<div [attr.class]="cls()">plain</div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Plain {
  readonly cls = computed(() => "ui-x own");
}

describe("order", () => {
  it("plain binding order", () => {
    const f = TestBed.createComponent(Plain);
    f.detectChanges();
    console.log("PLAIN", f.nativeElement.querySelector("div").className);
    expect(f.nativeElement.querySelector("div").className).toBe("ui-x own");
  });
});
