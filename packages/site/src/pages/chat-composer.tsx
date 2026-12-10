/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { ChatComposer } from "@danzatsu/agent-ui-blocks/chat-composer";
import "./chat-composer.css";

export default function Page() {
  return (
    <div className="ccc-demo">
      <ChatComposer />
    </div>
  );
}
