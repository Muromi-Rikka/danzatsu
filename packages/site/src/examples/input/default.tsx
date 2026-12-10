import { Input } from "@danzatsu/agent-ui/input";

export default function Example() {
  return (
    <Input
      aria-label="Search runs"
      placeholder="Search runs by name or agent"
      style={{ maxWidth: 320 }}
    />
  );
}
