import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui/select";

const MODELS = [
  { value: "sonnet", label: "Claude Sonnet" },
  { value: "opus", label: "Claude Opus" },
  { value: "haiku", label: "Claude Haiku" },
];

const EFFORTS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 320 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>Model</span>
        <Select defaultValue="sonnet" items={MODELS}>
          <SelectTrigger aria-label="Model">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODELS.map((model) => (
              <SelectItem key={model.value} value={model.value}>
                {model.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>Effort</span>
        <Select defaultValue="high" items={EFFORTS}>
          <SelectTrigger size="sm" aria-label="Effort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EFFORTS.map((effort) => (
              <SelectItem key={effort.value} value={effort.value}>
                {effort.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
