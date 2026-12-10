import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-solid/select";

export default function Example() {
  return (
    <Select>
      <SelectTrigger aria-label="Model">
        <SelectValue placeholder="Pick a model" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="sonnet">Claude Sonnet</SelectItem>
        <SelectItem value="opus">Claude Opus</SelectItem>
        <SelectItem value="haiku">Claude Haiku</SelectItem>
      </SelectContent>
    </Select>
  );
}
