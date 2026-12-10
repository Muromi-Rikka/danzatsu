import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-solid/combobox";

const PEOPLE = [
  { value: "ada", label: "Ada Lovelace" },
  { value: "grace", label: "Grace Hopper" },
  { value: "alan", label: "Alan Turing" },
];

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "320px" }}>
      <div style={{ display: "grid", gap: "6px" }}>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Assignee
        </span>
        <Combobox defaultValue="ada" items={PEOPLE}>
          <ComboboxInput aria-label="Assignee" placeholder="Search people" />
          <ComboboxContent>
            <ComboboxList>
              {PEOPLE.map((person) => (
                <ComboboxItem value={person.value}>{person.label}</ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
      <div style={{ display: "grid", gap: "6px" }}>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Reviewer
        </span>
        <Combobox>
          <ComboboxInput aria-label="Reviewer" placeholder="Search reviewers" />
          <ComboboxContent>
            <ComboboxList>
              <ComboboxItem value="grace">Grace Hopper</ComboboxItem>
              <ComboboxItem value="alan">Alan Turing</ComboboxItem>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
  );
}
