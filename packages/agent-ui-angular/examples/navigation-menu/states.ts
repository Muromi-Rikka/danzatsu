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
  selector: "dz-example",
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
    <dz-navigation-menu ariaLabel="Main">
      <dz-navigation-menu-list>
        <dz-navigation-menu-item value="product">
          <dz-navigation-menu-trigger>Product</dz-navigation-menu-trigger>
          <dz-navigation-menu-content>
            <dz-navigation-menu-link href="/agents" [current]="true">
              Agents
            </dz-navigation-menu-link>
            <dz-navigation-menu-link href="/runs">Runs</dz-navigation-menu-link>
          </dz-navigation-menu-content>
        </dz-navigation-menu-item>
        <dz-navigation-menu-item value="pricing">
          <dz-navigation-menu-link href="/pricing">Pricing</dz-navigation-menu-link>
        </dz-navigation-menu-item>
      </dz-navigation-menu-list>
      <dz-navigation-menu-viewport />
    </dz-navigation-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
