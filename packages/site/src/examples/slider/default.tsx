import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui/slider";

export default function Example() {
  return (
    <div style={{ width: 340 }}>
      <Slider defaultValue={32} max={100}>
        <SliderTrack>
          <SliderThumb index={0} aria-label="Context budget" />
        </SliderTrack>
      </Slider>
    </div>
  );
}
