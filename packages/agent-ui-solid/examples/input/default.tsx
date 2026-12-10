import { Input } from "@danzatsu/agent-ui-solid/input";

export default function Example() {
  return (
    <Input
      aria-label="Search runs"
      placeholder="Search runs by name or agent"
      style={{ "max-width": "320px" }}
    />
  );
}
