import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "@danzatsu/agent-ui-solid/navigation-menu";

export default function Page() {
  return (
    <div style={{ width: "100%", "max-width": "440px" }}>
      <NavigationMenu aria-label="Main">
        <NavigationMenuList>
          <NavigationMenuItem value="product">
            <NavigationMenuTrigger>Product</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/agents">Agents</NavigationMenuLink>
              <NavigationMenuLink href="/runs">Runs</NavigationMenuLink>
              <NavigationMenuLink href="/traces">Traces</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="docs">
            <NavigationMenuTrigger>Docs</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/docs/intro" current>
                Introduction
              </NavigationMenuLink>
              <NavigationMenuLink href="/docs/quickstart">Quickstart</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="pricing">
            <NavigationMenuLink href="/pricing">Pricing</NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
        <NavigationMenuViewport />
      </NavigationMenu>
    </div>
  );
}
