import type { Appointment } from './types';
import { toMinutes } from './utils';

export const START_HOUR = 8;
export const END_HOUR = 22;
export const PX_PER_MIN = 1;
export const GRID_HEIGHT = (END_HOUR - START_HOUR) * 60 * PX_PER_MIN;

export interface Placed { a: Appointment; start: number; end: number; lane: number; lanes: number }

/** Side-by-side layout for overlapping blocks: each overlapping cluster shares the column width. */
export function layoutDay(items: Appointment[]): Placed[] {
  const evs = items
    .filter((a) => a.time)
    .map((a) => ({ a, start: toMinutes(a.time as string), end: toMinutes(a.time as string) + a.durationMinutes }))
    .sort((x, y) => x.start - y.start || x.end - y.end);
  const out: Placed[] = [];
  let cluster: typeof evs = [];
  let clusterEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const placed = cluster.map((ev) => {
      let lane = laneEnds.findIndex((e) => e <= ev.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(ev.end); } else laneEnds[lane] = ev.end;
      return { ...ev, lane };
    });
    placed.forEach((p) => out.push({ ...p, lanes: laneEnds.length }));
    cluster = [];
  };
  for (const ev of evs) {
    if (cluster.length && ev.start >= clusterEnd) { flush(); clusterEnd = -1; }
    cluster.push(ev);
    clusterEnd = Math.max(clusterEnd, ev.end);
  }
  if (cluster.length) flush();
  return out;
}
