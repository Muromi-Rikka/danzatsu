import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui/field";

const inputStyle = {
  height: 36,
  padding: "0 12px",
  border: "1px solid #e5e5e5",
  borderRadius: 8,
  fontSize: 14,
};

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 20, width: 320 }}>
      <Field invalid>
        <FieldLabel>Repo path</FieldLabel>
        <input id="repo-path" defaultValue="/northwind/api" style={inputStyle} />
        <FieldError match>That path has no package.json.</FieldError>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>Retry on timeout</FieldTitle>
          <FieldDescription>Runs restart once before the agent gives up.</FieldDescription>
        </FieldContent>
        <input type="checkbox" defaultChecked aria-label="Retry on timeout" />
      </Field>
    </div>
  );
}
