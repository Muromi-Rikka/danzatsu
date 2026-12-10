import { Field, FieldDescription, FieldLabel } from "@danzatsu/agent-ui-solid/field";

const inputStyle = {
  height: "36px",
  padding: "0 12px",
  border: "1px solid #e5e5e5",
  "border-radius": "8px",
  "font-size": "14px",
};

export default function Example() {
  return (
    <Field style={{ width: "320px" }}>
      <FieldLabel>Work email</FieldLabel>
      <input id="work-email" type="email" value="ada@northwind.dev" style={inputStyle} />
      <FieldDescription>Run summaries and approval requests go here.</FieldDescription>
    </Field>
  );
}
