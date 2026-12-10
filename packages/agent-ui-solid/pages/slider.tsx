import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-solid/slider";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "26px", width: "100%", "max-width": "420px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <div style={{ display: "flex", "justify-content": "space-between" }}>
          <span style={{ "font-size": "14px", "font-weight": 600 }}>Context budget</span>
          <span style={{ "font-size": "13px", opacity: 0.6 }}>32 of 100</span>
        </div>
        <Slider defaultValue={32} max={100}>
          <SliderTrack>
            <SliderThumb index={0} aria-label="Context budget" />
          </SliderTrack>
        </Slider>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <div style={{ display: "flex", "justify-content": "space-between" }}>
          <span style={{ "font-size": "14px", "font-weight": 600 }}>Window range</span>
          <span style={{ "font-size": "13px", opacity: 0.6 }}>20 to 80</span>
        </div>
        <Slider defaultValue={[20, 80]} max={100}>
          <SliderTrack>
            <SliderThumb index={0} aria-label="Minimum context" />
            <SliderThumb index={1} aria-label="Maximum context" />
          </SliderTrack>
        </Slider>
      </div>
    </div>
  );
}
