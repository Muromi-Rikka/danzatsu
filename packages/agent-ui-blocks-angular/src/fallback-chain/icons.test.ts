import { TestBed } from "@angular/core/testing";
import type { Type } from "@angular/core";
import { afterEach, describe, expect, it } from "vitest";
import { AnthropicLogo, GoogleLogo, HubspotLogo, MicrosoftLogo, SlackLogo, XaiLogo } from "./icons";

function svgOf(component: Type<unknown>): SVGElement {
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  const svg = fixture.nativeElement.querySelector("svg") as SVGElement | null;
  expect(svg).not.toBeNull();
  return svg!;
}

afterEach(() => {
  TestBed.resetTestingModule();
});

describe("Fallback Chain brand icons", () => {
  it("draws the Anthropic wordmark at the tooltip size", () => {
    const svg = svgOf(AnthropicLogo);
    expect(svg.getAttribute("width")).toBe("16");
    expect(svg.getAttribute("height")).toBe("16");
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("fill")).toBe("currentColor");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("path")?.getAttribute("d")).toContain("M6.763 10.036");
  });

  it("draws the four Microsoft squares", () => {
    const svg = svgOf(MicrosoftLogo);
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    const fills = Array.from(svg.querySelectorAll("path")).map((path) => path.getAttribute("fill"));
    expect(fills).toEqual(["#F25022", "#7FBA00", "#00A4EF", "#FFB900"]);
  });

  it("draws the four Google colours", () => {
    const svg = svgOf(GoogleLogo);
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    const fills = Array.from(svg.querySelectorAll("path")).map((path) => path.getAttribute("fill"));
    expect(fills).toEqual(["#4285F4", "#34A853", "#FBBC05", "#EA4335"]);
  });

  it("draws the xAI mark on its own viewBox", () => {
    const svg = svgOf(XaiLogo);
    expect(svg.getAttribute("viewBox")).toBe("0 0 33.4 32");
    expect(svg.querySelectorAll("path")).toHaveLength(2);
  });

  it("draws the HubSpot sprocket in its brand colour", () => {
    const svg = svgOf(HubspotLogo);
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("fill")).toBe("#FF7A59");
  });

  it("draws all eight Slack lobes", () => {
    const svg = svgOf(SlackLogo);
    expect(svg.getAttribute("viewBox")).toBe("0 0 49.883 49.877");
    expect(svg.querySelectorAll("g")).toHaveLength(4);
    expect(svg.querySelectorAll("path")).toHaveLength(8);
  });
});
