import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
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
    BreadcrumbEllipsis,
    BreadcrumbPage,
  ],
  template: `
    <dz-breadcrumb>
      <dz-breadcrumb-list>
        <dz-breadcrumb-item>
          <dz-breadcrumb-link href="#home">Home</dz-breadcrumb-link>
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-item>
          <dz-breadcrumb-ellipsis />
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-item>
          <dz-breadcrumb-link href="#traces">Traces</dz-breadcrumb-link>
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-item>
          <dz-breadcrumb-page>Run 482</dz-breadcrumb-page>
        </dz-breadcrumb-item>
      </dz-breadcrumb-list>
    </dz-breadcrumb>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
