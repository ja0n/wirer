import type { Position } from './types';

export type WirePath = 'curve' | 'straight' | 'grid';

const MIN_REACH = 40;
const MAX_REACH = 160;
const MIN_ARROW_LENGTH = 120;

/** How far the curve goes sideways at both ends. The direction is -1 when it is drawn from an input. */
function getReach (from: Position, to: Position, direction: number, zoom: number) {
  const forward = (to.x - from.x) * direction;
  const limit = forward < 0 ? MAX_REACH * zoom : Infinity;
  return Math.min(
    Math.max(MIN_REACH * zoom, Math.abs(forward) / 2),
    limit,
    Math.hypot(to.x - from.x, to.y - from.y) / 2,
  ) * direction;
}

export function describeCurve (from: Position, to: Position, direction = 1, zoom = 1) {
  const reach = getReach(from, to, direction, zoom);
  return ['M', from.x, from.y, 'C', from.x + reach, from.y, to.x - reach, to.y, to.x, to.y].join(' ');
}

/** The middle of the curve, and where it goes there, in degrees. Nothing when the wire is short. */
export function getMiddle (from: Position, to: Position, direction = 1, zoom = 1) {
  const [x, y] = [to.x - from.x, to.y - from.y];
  if (Math.hypot(x, y) < MIN_ARROW_LENGTH * zoom) return undefined;
  const reach = getReach(from, to, direction, zoom);
  const angle = Math.atan2(y * direction, (x - reach) * direction) * 180 / Math.PI;
  return { x: from.x + x / 2, y: from.y + y / 2, angle };
}

// they fit in the gap that `Wirer.arrange` leaves before a column
const FIRST_LANE = 18;
const LANE_GAP = 8;
const LANES = 6;
const MAX_CORNER = 10;
const DETOUR = 48;

function getGridPoints (from: Position, to: Position, lane: number, zoom: number) {
  const reach = (FIRST_LANE + lane % LANES * LANE_GAP) * zoom;
  if (to.x > from.x) {
    if (Math.abs(to.y - from.y) < 1) return [from, to];
    const x = Math.max(to.x - reach, from.x + Math.min(FIRST_LANE * zoom, (to.x - from.x) / 2));
    return [from, { x, y: from.y }, { x, y: to.y }, to];
  }
  const [right, left] = [from.x + reach, to.x - reach];
  // between nodes side by side there is no room to go back, so it passes above them
  const isBeside = Math.abs(to.y - from.y) < 2 * DETOUR * zoom;
  const y = isBeside ? Math.min(from.y, to.y) - DETOUR * zoom : (from.y + to.y) / 2;
  return [from, { x: right, y: from.y }, { x: right, y }, { x: left, y }, { x: left, y: to.y }, to];
}

const getDistance = (a: Position, b: Position) => Math.hypot(b.x - a.x, b.y - a.y);

function moveTowards (from: Position, to: Position, length: number) {
  const part = length / (getDistance(from, to) || 1);
  return [from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part];
}

function describeCorners (points: Position[], zoom: number) {
  const corners = points.slice(1, -1).flatMap((point, index) => {
    const [before, after] = [points[index], points[index + 2]];
    const size = Math.min(MAX_CORNER * zoom, getDistance(before, point) / 2, getDistance(point, after) / 2);
    return ['L', ...moveTowards(point, before, size), 'Q', point.x, point.y, ...moveTowards(point, after, size)];
  });
  const [from, to] = [points[0], points[points.length - 1]];
  return ['M', from.x, from.y, ...corners, 'L', to.x, to.y].join(' ');
}

/** The middle of the longest part, and where it goes there. */
function getLongestMiddle (points: Position[]) {
  const parts = points.slice(1).map((to, index) => ({ from: points[index], to }));
  const { from, to } = parts.reduce((a, b) => getDistance(b.from, b.to) > getDistance(a.from, a.to) ? b : a);
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, angle: Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI };
}

type Options = {
  /** -1 when it is drawn from an input. */
  direction?: number;
  zoom?: number;
  /** Keeps the wires of `grid` that go to the same node apart. */
  lane?: number;
};

/** The path of a wire, and where its arrow goes unless it is short. */
export function describeWire (path: WirePath, from: Position, to: Position, { direction = 1, zoom = 1, lane = 0 }: Options = {}) {
  if (path !== 'straight' && path !== 'grid') {
    return { d: describeCurve(from, to, direction, zoom), middle: getMiddle(from, to, direction, zoom) };
  }
  const [output, input] = direction < 0 ? [to, from] : [from, to];
  const points = path === 'grid' ? getGridPoints(output, input, lane, zoom) : [output, input];
  const isShort = getDistance(from, to) < MIN_ARROW_LENGTH * zoom;
  return { d: describeCorners(points, zoom), middle: isShort ? undefined : getLongestMiddle(points) };
}
