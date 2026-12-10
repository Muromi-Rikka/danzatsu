import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-solid/select";

const MODELS = [
  { value: "sonnet", label: "Claude Sonnet" },
  { value: "opus", label: "Claude Opus" },
  { value: "haiku", label: "Claude Haiku" },
];

export default function Example() {
  return (
    <Select defaultValue="haiku" items={MODELS}>
      <SelectTrigger size="sm" aria-label="Model">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MODELS.map((model) => (
          <SelectItem value={model.value}>{model.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
