import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@danzatsu/agent-ui-angular/pagination";

@Component({
  selector: "dz-page",
  imports: [
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationPrevious,
    PaginationLink,
    PaginationNext,
    PaginationEllipsis,
  ],
  template: `
    <div style="width: 100%; max-width: 440px">
      <dz-pagination [page]="3" [pageCount]="6" ariaLabel="Runs">
        <dz-pagination-content>
          <dz-pagination-item>
            <dz-pagination-previous />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-link [page]="1" />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-link [page]="2" />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-link [page]="3" [isActive]="true" />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-link [page]="4" />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-ellipsis />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-link [page]="6" />
          </dz-pagination-item>
          <dz-pagination-item>
            <dz-pagination-next />
          </dz-pagination-item>
        </dz-pagination-content>
      </dz-pagination>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
