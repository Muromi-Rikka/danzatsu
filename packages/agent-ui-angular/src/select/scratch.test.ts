import "@angular/compiler";
import { Component, Directive, InjectionToken, inject } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

const TOKEN2 = new InjectionToken<string>("hostdir-probe");

@Directive({
  selector: "[probeHost]",
  standalone: true,
  providers: [{ provide: TOKEN2, useValue: "hostdir" }],
})
class ProbeHost {}

@Component({
  selector: "dz-hd-trigger",
  template: `<span>{{ value }}</span>`,
  standalone: true,
})
class HdTrigger {
  readonly value = inject(TOKEN2, { optional: true }) ?? "missing";
}

@Component({
  selector: "dz-hd-host",
  hostDirectives: [ProbeHost],
  template: `<ng-content />`,
  imports: [HdTrigger],
  standalone: true,
})
class HdHost {}

@Component({
  selector: "dz-hd-root",
  imports: [HdHost, HdTrigger],
  template: `<dz-hd-host><dz-hd-trigger /></dz-hd-host>`,
  standalone: true,
})
class HdRoot {}

describe("host directive providers to content", () => {
  it("content sees host directive providers", () => {
    const f = TestBed.createComponent(HdRoot);
    f.detectChanges();
    expect(f.nativeElement.querySelector("dz-hd-trigger span")?.textContent).toContain("hostdir");
  });
});
