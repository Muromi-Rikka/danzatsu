import { Field, FieldDescription, FieldLabel } from "@danzatsu/agent-ui/field";

const inputStyle = {
  height: 36,
  padding: "0 12px",
  border: "1px solid #e5e5e5",
  borderRadius: 8,
  fontSize: 14,
};

export default function Example() {
  return (
    <Field style={{ width: 320 }}>
      <FieldLabel>Work email</FieldLabel>
      <input id="work-email" type="email" defaultValue="ada@northwind.dev" style={inputStyle} />
      <FieldDescription>Run summaries and approval requests go here.</FieldDescription>
    </Field>
  );
}
