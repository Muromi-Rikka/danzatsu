import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-solid/combobox";

export default function Example() {
  return (
    <Combobox>
      <ComboboxInput aria-label="Country" placeholder="Search countries" />
      <ComboboxContent>
        <ComboboxList>
          <ComboboxItem value="se">Sweden</ComboboxItem>
          <ComboboxItem value="ch">Switzerland</ComboboxItem>
          <ComboboxItem value="jp">Japan</ComboboxItem>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
