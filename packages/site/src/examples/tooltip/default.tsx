import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui/tooltip";

export default function Example() {
  return (
    <Tooltip>
      <TooltipTrigger>Hover me</TooltipTrigger>
      <TooltipContent>Saved two minutes ago</TooltipContent>
    </Tooltip>
  );
}
