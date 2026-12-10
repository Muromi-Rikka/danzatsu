import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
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

export default function Page() {
  return (
    <FieldGroup style={{ width: "100%", "max-width": "420px" }}>
      <Field>
        <FieldLabel>Workspace name</FieldLabel>
        <input id="workspace-name" value="Northwind" style={inputStyle} />
        <FieldDescription>Shown to everyone who joins this workspace.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>Work email</FieldLabel>
        <input id="field-work-email" type="email" value="ada@northwind.dev" style={inputStyle} />
        <FieldDescription>Run summaries and approval requests go here.</FieldDescription>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>Retry on timeout</FieldTitle>
          <FieldDescription>Runs restart once before the agent gives up.</FieldDescription>
        </FieldContent>
        <input type="checkbox" checked aria-label="Retry on timeout" />
      </Field>
    </FieldGroup>
  );
}
