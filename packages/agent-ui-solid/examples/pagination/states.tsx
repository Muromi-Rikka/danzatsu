import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@danzatsu/agent-ui-solid/pagination";

export default function Example() {
  return (
    <Pagination page={5} pageCount={5} aria-label="Runs">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={3} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={4} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={5} isActive />
        </PaginationItem>
        <PaginationItem>
          <PaginationNext />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
