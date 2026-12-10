import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "@danzatsu/agent-ui-angular/navigation-menu";

@Component({
  selector: "dz-page",
  imports: [
    NavigationMenu,
    NavigationMenuList,
    NavigationMenuItem,
    NavigationMenuTrigger,
    NavigationMenuContent,
    NavigationMenuLink,
    NavigationMenuViewport,
  ],
  template: `
    <div style="width: 100%; max-width: 440px">
      <dz-navigation-menu ariaLabel="Main">
        <dz-navigation-menu-list>
          <dz-navigation-menu-item value="product">
            <dz-navigation-menu-trigger>Product</dz-navigation-menu-trigger>
            <dz-navigation-menu-content>
              <dz-navigation-menu-link href="/agents">Agents</dz-navigation-menu-link>
              <dz-navigation-menu-link href="/runs">Runs</dz-navigation-menu-link>
              <dz-navigation-menu-link href="/traces">Traces</dz-navigation-menu-link>
            </dz-navigation-menu-content>
          </dz-navigation-menu-item>
          <dz-navigation-menu-item value="docs">
            <dz-navigation-menu-trigger>Docs</dz-navigation-menu-trigger>
            <dz-navigation-menu-content>
              <dz-navigation-menu-link href="/docs/intro" [current]="true">
                Introduction
              </dz-navigation-menu-link>
              <dz-navigation-menu-link href="/docs/quickstart">
                Quickstart
              </dz-navigation-menu-link>
            </dz-navigation-menu-content>
          </dz-navigation-menu-item>
          <dz-navigation-menu-item value="pricing">
            <dz-navigation-menu-link href="/pricing">Pricing</dz-navigation-menu-link>
          </dz-navigation-menu-item>
        </dz-navigation-menu-list>
        <dz-navigation-menu-viewport />
      </dz-navigation-menu>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
