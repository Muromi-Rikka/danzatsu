import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@danzatsu/agent-ui-angular/pagination";

@Component({
  selector: "dz-example",
  imports: [
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationPrevious,
    PaginationLink,
    PaginationNext,
  ],
  template: `
    <dz-pagination [page]="5" [pageCount]="5" ariaLabel="Runs">
      <dz-pagination-content>
        <dz-pagination-item>
          <dz-pagination-previous />
        </dz-pagination-item>
        <dz-pagination-item>
          <dz-pagination-link [page]="3" />
        </dz-pagination-item>
        <dz-pagination-item>
          <dz-pagination-link [page]="4" />
        </dz-pagination-item>
        <dz-pagination-item>
          <dz-pagination-link [page]="5" [isActive]="true" />
        </dz-pagination-item>
        <dz-pagination-item>
          <dz-pagination-next />
        </dz-pagination-item>
      </dz-pagination-content>
    </dz-pagination>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
