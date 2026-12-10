import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentMetroMap } from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";
import type { MetroLine, MetroStation } from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";

const STATIONS: MetroStation[] = [
  { id: "review", label: "Review", col: 0, row: 0 },
  { id: "staging", label: "Staging", col: 1, row: 0 },
  {
    id: "signoff",
    label: "Sign-off",
    col: 2,
    row: 0,
    detail: "QA's results and your OK before it goes to production.",
  },
  { id: "prod", label: "Production", col: 3, row: 0, labelSide: "above" },
];

const BASE_LINE: MetroLine = {
  id: "planner",
  name: "Planner",
  model: "Claude Opus 5.5",
  stations: ["review", "staging", "signoff", "prod"],
};

type Decision = "waiting" | "approved" | "rejected";

@Component({
  selector: "dz-example",
  imports: [AgentMetroMap],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-metro-map
        title="Ship v2.4"
        [lines]="lines()"
        [stations]="stations()"
        (onApprove)="decided('approved')"
        (onReject)="decided('rejected')"
      />
      @if (decision() !== "waiting") {
        <button type="button" (click)="decision.set('waiting')">Run it again</button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly decision = signal<Decision>("waiting");

  protected readonly line = computed<MetroLine>(() =>
    this.decision() === "approved"
      ? { ...BASE_LINE, at: "prod", status: "done" }
      : this.decision() === "rejected"
        ? { ...BASE_LINE, at: "staging", status: "idle" }
        : { ...BASE_LINE, at: "signoff", status: "running" },
  );

  protected readonly lines = computed<MetroLine[]>(() => [this.line()]);

  protected readonly stations = computed<MetroStation[]>(() =>
    STATIONS.map((station) =>
      station.id === "signoff"
        ? { ...station, status: this.decision() === "waiting" ? "waiting" : undefined }
        : station,
    ),
  );

  protected decided(next: Decision): void {
    this.decision.set(next);
  }
}
