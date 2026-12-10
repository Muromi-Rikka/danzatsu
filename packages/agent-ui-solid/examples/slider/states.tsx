import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-solid/slider";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "24px", width: "340px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <span>Context window, in thousands of tokens</span>
        <Slider defaultValue={[20, 80]} max={100}>
          <SliderTrack>
            <SliderThumb index={0} aria-label="Minimum context" />
            <SliderThumb index={1} aria-label="Maximum context" />
          </SliderTrack>
        </Slider>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <span>Retries, disabled</span>
        <Slider defaultValue={60} max={100} disabled>
          <SliderTrack>
            <SliderThumb index={0} aria-label="Retries" />
          </SliderTrack>
        </Slider>
      </div>
    </div>
  );
}
