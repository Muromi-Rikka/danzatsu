import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui-solid/field";

const inputStyle = {
  height: "36px",
  padding: "0 12px",
  border: "1px solid #e5e5e5",
  "border-radius": "8px",
  "font-size": "14px",
};

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "20px", width: "320px" }}>
      <Field invalid>
        <FieldLabel>Repo path</FieldLabel>
        <input id="repo-path" value="/northwind/api" style={inputStyle} />
        <FieldError match>That path has no package.json.</FieldError>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>Retry on timeout</FieldTitle>
          <FieldDescription>Runs restart once before the agent gives up.</FieldDescription>
        </FieldContent>
        <input type="checkbox" checked aria-label="Retry on timeout" />
      </Field>
    </div>
  );
}
