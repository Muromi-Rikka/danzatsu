export function timeScale(from: number, to: number, width: number): (t: number) => number {
  const span = to - from;
  if (span <= 0 || width <= 0) return () => 0;
  return (t: number) => ((t - from) / span) * width;
}

const STEPS = [
  1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21_600, 43_200, 86_400,
];

export function timeTicks(from: number, to: number, count: number): number[] {
  const span = to - from;
  if (span <= 0) return [from];
  const target = span / Math.max(1, count);
  let step = STEPS.at(-1) ?? 86_400;
  for (const candidate of STEPS) {
    if (candidate >= target) {
      step = candidate;
      break;
    }
  }
  const start = Math.ceil(from / step) * step;
  const ticks: number[] = [];
  for (let t = start; t <= to && ticks.length < 64; t += step) ticks.push(t);
  return ticks;
}

export function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
