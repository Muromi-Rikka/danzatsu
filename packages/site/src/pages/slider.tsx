import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui/slider";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 26, width: "100%", maxWidth: 420 }}>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Context budget</span>
          <span style={{ fontSize: 13, opacity: 0.6 }}>32 of 100</span>
        </div>
        <Slider defaultValue={32} max={100}>
          <SliderTrack>
            <SliderThumb index={0} aria-label="Context budget" />
          </SliderTrack>
        </Slider>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Window range</span>
          <span style={{ fontSize: 13, opacity: 0.6 }}>20 to 80</span>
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
