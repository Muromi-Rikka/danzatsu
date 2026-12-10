import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui-solid/tooltip";

export default function Example() {
  return (
    <Tooltip>
      <TooltipTrigger>Show shortcut</TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        Press Command K to open the command bar
      </TooltipContent>
    </Tooltip>
  );
}
