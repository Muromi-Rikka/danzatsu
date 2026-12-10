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
  selector: "dz-page",
  imports: [
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbSeparator,
    BreadcrumbPage,
  ],
  template: `
    <div style="width: 100%; max-width: 520px">
      <dz-breadcrumb>
        <dz-breadcrumb-list>
          <dz-breadcrumb-item>
            <dz-breadcrumb-link href="#home">Home</dz-breadcrumb-link>
          </dz-breadcrumb-item>
          <dz-breadcrumb-separator />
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
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
