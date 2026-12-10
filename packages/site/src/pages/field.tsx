import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui/field";

const inputStyle = {
  height: 36,
  padding: "0 12px",
  border: "1px solid var(--dz-border, #e5e5e5)",
  borderRadius: 8,
  fontSize: 14,
};

export default function Page() {
  return (
    <FieldGroup style={{ width: "100%", maxWidth: 420 }}>
      <Field>
        <FieldLabel>Workspace name</FieldLabel>
        <input id="workspace-name" defaultValue="Northwind" style={inputStyle} />
        <FieldDescription>Shown to everyone who joins this workspace.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>Work email</FieldLabel>
        <input
          id="field-work-email"
          type="email"
          defaultValue="ada@northwind.dev"
          style={inputStyle}
        />
        <FieldDescription>Run summaries and approval requests go here.</FieldDescription>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldTitle>Retry on timeout</FieldTitle>
          <FieldDescription>Runs restart once before the agent gives up.</FieldDescription>
        </FieldContent>
        <input type="checkbox" defaultChecked aria-label="Retry on timeout" />
      </Field>
    </FieldGroup>
  );
}
