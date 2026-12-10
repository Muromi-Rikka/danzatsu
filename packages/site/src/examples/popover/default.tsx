import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui/popover";

export default function Example() {
  return (
    <Popover>
      <PopoverTrigger>Show details</PopoverTrigger>
      <PopoverContent>
        <PopoverHeader>
          <PopoverTitle>Run 142</PopoverTitle>
          <PopoverDescription>Started 4 minutes ago by Mira.</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}
