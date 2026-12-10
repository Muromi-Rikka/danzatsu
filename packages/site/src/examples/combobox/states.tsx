import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui/combobox";

const COUNTRIES = [
  { value: "se", label: "Sweden" },
  { value: "ch", label: "Switzerland" },
  { value: "jp", label: "Japan" },
];

export default function Example() {
  return (
    <Combobox defaultValue="ch" items={COUNTRIES}>
      <ComboboxInput aria-label="Country" placeholder="Search countries" />
      <ComboboxContent>
        <ComboboxList>
          {COUNTRIES.map((country) => (
            <ComboboxItem key={country.value} value={country.value}>
              {country.label}
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
