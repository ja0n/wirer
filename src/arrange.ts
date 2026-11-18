import type Node from './Node';
import type { Position } from './types';

const GAP = { x: 64, y: 32 };
// what a wire needs to pass above the nodes of a column
const HEADER = 32;

const getLinked = (node: Node, ...sides: string[]) => [...new Set(sides.flatMap(side =>
  node.getPorts(side).flatMap(({ connections }) => connections.map(({ nodeId }) => node.wirer.getNode(nodeId)))))];

/** Splits the nodes into groups joined by wires, and those without any. */
function groupNodes (nodes: Node[], getNext: (node: Node) => Node[]) {
  const seen = new Set<Node>();
  const groups = nodes.map(first => {
    const group = seen.has(first) ? [] : [first];
    for (const node of group) {
      if (!seen.has(node)) group.push(...getNext(node).filter(next => !group.includes(next)));
      seen.add(node);
    }
    return group;
  });
  return { groups: groups.filter(({ length }) => length > 1), loose: groups.filter(({ length }) => length === 1).flat() };
}

/** Places a flow from left to right: steps with their headers in line, branches below, and values below what uses them. */
export default function arrange (nodes: Node[]): Map<Node, Position> {
  const places = new Map<Node, Position>();
  if (!nodes.length) return places;

  const inside = new Set(nodes);
  const link = (...sides: string[]) => (node: Node) => getLinked(node, ...sides).filter(other => other !== node && inside.has(other));
  const [getSteps, getNext, getSources] = [link('flow_out'), link('flow_out', 'out'), link('in')];
  const getPrevious = link('flow_in');
  const isStep = (node: Node) => getSteps(node).length + getPrevious(node).length > 0;
  const left = Math.min(...nodes.map(({ x }) => x));
  let top = Math.min(...nodes.map(({ y }) => y));

  const placeGroup = (lanes: { nodes: Node[], floor?: () => number }[], columns: Map<Node, number>) => {
    const widths: number[] = [];
    columns.forEach((column, { cfg }) => { widths[column] = Math.max(widths[column] ?? 0, cfg.width); });
    const starts = widths.map((_, column) => widths.slice(0, column).reduce((x, width) => x + (width ?? 0) + GAP.x, left));
    const bottoms = widths.map(() => top);
    for (const { nodes, floor } of lanes) {
      const taken = nodes.map(node => columns.get(node));
      const [first, last] = [Math.min(...taken), Math.max(...taken)];
      const y = Math.max(floor?.() ?? top, ...bottoms.slice(first, last + 1));
      for (let column = first; column <= last; column++) bottoms[column] = y + HEADER + GAP.y;
      nodes.forEach((node, index) => {
        places.set(node, { x: starts[taken[index]], y });
        bottoms[taken[index]] = y + node.cfg.height + GAP.y;
      });
    }
    top = Math.max(...bottoms) + GAP.y;
  };

  const { groups, loose } = groupNodes([...nodes].sort((a, b) => a.y - b.y || a.x - b.x), link('flow_out', 'out', 'flow_in', 'in'));
  for (const group of groups) {
    const starts = group.filter(node => isStep(node) && !getPrevious(node).length);

    const order: Node[] = [];
    const visited = new Set<Node>();
    const visit = (node: Node) => {
      if (visited.has(node)) return;
      visited.add(node);
      getNext(node).forEach(visit);
      order.unshift(node);
    };
    [...starts, ...group].forEach(visit);
    // wires that go back to an earlier step do not count
    const position = new Map(order.map((node, index) => [node, index]));
    const getLater = (node: Node) => getNext(node).filter(next => position.get(next) > position.get(node));

    const columns = new Map(order.map(node => [node, 0]));
    order.forEach(node => getLater(node).forEach(next => columns.set(next, Math.max(columns.get(next), columns.get(node) + 1))));
    // values stay close to the first node that uses them
    [...order].reverse().filter(node => !isStep(node) && getLater(node).length).forEach(node => {
      columns.set(node, Math.min(...getLater(node).map(next => columns.get(next))) - 1);
    });

    const lanes: Parameters<typeof placeGroup>[0] = [];
    const inLane = new Set<Node>();
    const follow = (first: Node) => {
      if (inLane.has(first)) return;
      const lane = [first];
      lanes.push({ nodes: lane });
      // grows while it goes through
      for (const node of lane) {
        inLane.add(node);
        lane.push(...getSteps(node).filter(next => !inLane.has(next) && columns.get(next) > columns.get(node)).slice(0, 1));
      }
      // the last ones first, so the wires of the others go around them
      [...lane].reverse().forEach(node => getSteps(node).forEach(follow));
    };
    const placeSources = (node: Node) => getSources(node).filter(source => !inLane.has(source)).forEach(source => {
      if (inLane.has(source)) return;
      inLane.add(source);
      lanes.push({ nodes: [source], floor: () => places.get(node).y });
      placeSources(source);
    });

    [...starts, ...group.filter(isStep)].forEach(follow);
    lanes.flatMap(({ nodes }) => nodes).forEach(placeSources);
    // what is left leads to no step
    [...order].reverse().filter(node => !inLane.has(node)).forEach(node => {
      if (inLane.has(node)) return;
      inLane.add(node);
      lanes.push({ nodes: [node] });
      placeSources(node);
    });
    placeGroup(lanes, columns);
  }

  if (loose.length) placeGroup([{ nodes: loose }], new Map(loose.map((node, index) => [node, index])));
  return places;
}
