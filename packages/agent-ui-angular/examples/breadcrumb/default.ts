import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@danzatsu/agent-ui-angular/breadcrumb";

@Component({
  selector: "dz-example",
  imports: [
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbSeparator,
    BreadcrumbPage,
  ],
  template: `
    <dz-breadcrumb>
      <dz-breadcrumb-list>
        <dz-breadcrumb-item>
          <dz-breadcrumb-link href="#projects">Projects</dz-breadcrumb-link>
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-item>
          <dz-breadcrumb-link href="#projects/billing">Billing</dz-breadcrumb-link>
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-item>
          <dz-breadcrumb-page>Sync run</dz-breadcrumb-page>
        </dz-breadcrumb-item>
      </dz-breadcrumb-list>
    </dz-breadcrumb>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
