import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui-solid/popover";

export default function Example() {
  return (
    <Popover>
      <PopoverTrigger>Show portal popover</PopoverTrigger>
      <PopoverContent inline={false}>
        <PopoverHeader>
          <PopoverTitle>Queue status</PopoverTitle>
          <PopoverDescription>Three runs are waiting and one is in progress.</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}
