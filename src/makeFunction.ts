import type Wirer from './Wirer';
import type Node from './Node';
import type Port from './Port';
import { CALL, ENTRY, Param, RETURN } from './functions';
import { fullName, Variable } from './variables';

const LOOPS = ['repeat', 'while', 'forEach'];
/** Value nodes that give the same when there are two of them. */
const COPYABLE = ['SourceNumber', 'SourceString', 'SourceBoolean', 'Operation', 'list', 'object', 'getItem', 'getVariable', 'get', 'lib', 'contextValue'];
const GAP = 60;

type Link = { from: Port, to: Port };

const isValue = (node: Node) => !node.getPorts('flow_in').length;
const isCopyable = (node: Node) => COPYABLE.includes(node._refNode);
const isLoopBody = ({ node, id }: Port) => LOOPS.includes(node._refNode) && Number(id) === 0;
const isCallback = ({ node, id }: Port) =>
  ['call', 'new'].includes(node._refNode) && Number(id) >= node.cfg.ports.flow_out;
const isAside = (port: Port) => isLoopBody(port) || isCallback(port);

/** How the nodes of one canvas read each other, through wires and through names. */
class Reads {
  private wirer: Wirer;
  links: Link[];

  constructor (wirer: Wirer) {
    this.wirer = wirer;
    this.links = wirer.render._wires.map(wire => {
      const [a, b] = wire.getPorts();
      return a.direction === 'out' ? { from: a, to: b } : { from: b, to: a };
    });
  }

  getVariable (node: Node): Variable | undefined {
    return this.wirer.getVariable(node.inputs.variable);
  }

  getNamedPort (node: Node): Port | undefined {
    const { source } = this.getVariable(node) ?? {};
    return source && this.wirer.getNode(source.nodeId)?.getPort('out', source.port);
  }

  getSources (node: Node): Node[] {
    const wired = this.links.filter(({ from, to }) => from.type === 'data' && to.node === node).map(({ from }) => from.node);
    const named = this.getNamedPort(node)?.node;
    return named ? [...wired, named] : wired;
  }

  getReaders (node: Node): Node[] {
    return this.wirer.nodes.filter(other => this.getSources(other).includes(node));
  }

  /** A variable that only the function around these nodes has. */
  isPrivate (node: Node) {
    const variable = this.getVariable(node);
    return !!variable && !variable.source && !!this.wirer.parent && this.wirer.ownsVariable(variable.id);
  }

  /** Whether it can give something else later, although nothing it reads has changed. */
  isChanging (node: Node) {
    const variable = this.getVariable(node);
    return node._refNode === 'get'
      || (node._refNode === 'getVariable' && !!variable && !variable.source && !variable.constant && !this.isPrivate(node));
  }
}

/**
 * The nodes to move, and those that also stay for others to read.
 * A step reads its inputs once, so values that can change have to be on the side that reads them.
 */
function chooseNodes (reads: Reads, selected: Node[], isStep: boolean) {
  const inside = new Set(selected);
  const isRead = (node: Node) => reads.getReaders(node).some(reader => inside.has(reader));
  /** Whether a value leads back to these nodes, or to one that passes the test. */
  const leadsTo = (node: Node, canPass: (node: Node) => boolean, test: (node: Node) => boolean = () => false): boolean =>
    test(node) || reads.getSources(node).some(source => inside.has(source) || (canPass(source) && leadsTo(source, canPass, test)));

  const addReadOnTheWay = () => {
    const missing = [...inside].flatMap(node => reads.getSources(node))
      .find(source => !inside.has(source) && isCopyable(source) && !reads.isPrivate(source)
        && leadsTo(source, isCopyable, node => isStep && reads.isChanging(node)));
    if (missing) inside.add(missing);
    return !!missing;
  };

  let staying = new Set<Node>();
  const separateReadOutside = () => {
    staying = new Set();
    let size: number;
    do {
      size = staying.size;
      for (const node of [...inside].filter(isValue)) {
        if (!reads.getReaders(node).some(reader => !inside.has(reader) || staying.has(reader))) continue;
        // two of it would not be the same object, so it stays and becomes an input
        if (!isCopyable(node) || !isRead(node)) {
          inside.delete(node);
          return true;
        }
        staying.add(node);
      }
    } while (staying.size !== size);
    return false;
  };

  while ((isStep && separateReadOutside()) || addReadOnTheWay());

  const stuck = [...inside].flatMap(node => reads.getSources(node))
    .find(source => !inside.has(source) && isValue(source) && leadsTo(source, isValue));
  if (stuck) {
    throw new Error(`${fullName(stuck)} needs a value from these nodes and gives one back, so they cannot be one function.`);
  }
  return { inside, staying };
}

/** Follows the flow back to where it enters the nodes. */
function* walkBack (node: Node, inside: Set<Node>): Generator<Port> {
  const seen = new Set<Node>();
  while (!seen.has(node)) {
    seen.add(node);
    const [connection] = node.getPort('flow_in', 0)?.connections ?? [];
    const previous = connection && node.wirer.getNode(connection.nodeId);
    if (!previous || !inside.has(previous)) return;
    yield previous.getPort('flow_out', connection.id);
    node = previous;
  }
}

function findFlow (inside: Set<Node>, links: Link[]) {
  const steps = [...inside].filter(node => !isValue(node));
  const passes = (node: Node, test: (port: Port) => boolean) => [...walkBack(node, inside)].some(test);

  for (const [refNode, test, place] of [['break', isLoopBody, 'loop'], ['return', isCallback, 'callback']] as const) {
    const lost = steps.find(node => node._refNode === refNode && !passes(node, test));
    if (lost) throw new Error(`${lost.cfg.title} belongs to a ${place} that is not selected. Select the ${place} too, or leave ${lost.cfg.title} out.`);
  }

  const flow = links.filter(({ from }) => from.type === 'flow');
  const entering = flow.filter(({ from, to }) => !inside.has(from.node) && inside.has(to.node));
  const leaving = flow.filter(({ from, to }) => inside.has(from.node) && !inside.has(to.node));
  const firsts = entering.length ? entering.map(({ to }) => to)
    : steps.map(node => node.getPort('flow_in', 0)).filter(({ connections }) => !connections.length);
  if (firsts.length > 1) throw new Error(`These nodes are entered in ${firsts.length} places. Select nodes with one way in and one way out.`);
  if (leaving.length > 1) throw new Error(`These nodes are left in ${leaving.length} places. Select nodes with one way in and one way out.`);

  const [first] = firsts;
  const [exit] = leaving;
  if (exit && (isAside(exit.from) || passes(exit.from.node, isAside))) {
    throw new Error('The flow goes on from inside a loop or callback. Select everything in it too, or leave it out.');
  }

  const isReached = (node: Node) => node === first?.node || [...walkBack(node, inside)].some(port => port.node === first?.node);
  // when nothing follows, every end can go to a return without changing what runs
  const ends = exit ? [exit.from] : steps.filter(node => isReached(node) && !passes(node, isAside))
    .flatMap(node => node.getPorts('flow_out')).filter(port => !port.connections.length && !isAside(port));
  return { entering: entering[0]?.from, first, ends, leaving: exit?.to };
}

function describeInput (wirer: Wirer, source: Port, targets: Port[]): Partial<Param> {
  const [target] = targets;
  const isKnown = (port?: Port) => port?.types?.length && !port.types.includes('unknown');
  const { types, dataType } = isKnown(source) || !isKnown(target) ? source : target;
  // items of a list are only numbered
  const label = isNaN(Number(target?.label ?? NaN)) ? target?.label : undefined;
  return {
    name: wirer.getNamedOutput(source)?.name ?? label ?? source.label,
    types: types ?? ['unknown'],
    dataType,
    optional: targets.length > 0 && targets.every(({ optional }) => optional),
  };
}

export function makeFunction (wirer: Wirer, selected: Node[]): Node {
  const reads = new Reads(wirer);
  const usable = selected.filter(node => !['start', ENTRY, RETURN].includes(node._refNode)
    && !(node._refNode === 'getVariable' && reads.isPrivate(node)));
  const setter = usable.find(node => reads.isPrivate(node));
  if (setter) {
    const { name } = reads.getVariable(setter);
    throw new Error(`Only ${wirer.definition.name} has the variable ${name}, so another function cannot set it. Leave ${fullName(setter)} out, or use a shared variable.`);
  }
  if (!usable.length) throw new Error('Select the nodes to put in the function.');

  const isStep = usable.some(node => !isValue(node));
  const { inside, staying } = chooseNodes(reads, usable, isStep);
  if (!inside.size) throw new Error('Other nodes need all of these values. Select what uses them too.');
  const flow = findFlow(inside, reads.links);
  const nodes = [...inside];
  const isOutside = (node: Node) => !inside.has(node) || staying.has(node);

  const inputs = new Map<Port, { wired: Port[], named: Node[] }>();
  const outputs = new Map<Port, { wired: Port[], variable?: Variable }>();
  const getInput = (port: Port) => inputs.get(port) ?? inputs.set(port, { wired: [], named: [] }).get(port);
  const getOutput = (port: Port) => outputs.get(port) ?? outputs.set(port, { wired: [], variable: wirer.getNamedOutput(port) }).get(port);
  for (const { from, to } of reads.links.filter(({ from }) => from.type === 'data')) {
    if (!inside.has(from.node) && inside.has(to.node)) getInput(from).wired.push(to);
    if (!isOutside(from.node) && isOutside(to.node)) getOutput(from).wired.push(to);
  }
  for (const node of wirer.nodes) {
    const port = reads.getNamedPort(node);
    if (!port) continue;
    if (!inside.has(port.node) && inside.has(node)) getInput(port).named.push(node);
    if (!isOutside(port.node) && isOutside(node)) getOutput(port);
  }

  const definition = wirer.addFunction({
    isStep,
    inputs: [...inputs].map(([port, { wired }]) => describeInput(wirer, port, wired)),
    outputs: [...outputs].map(([port, { variable }]) =>
      ({ name: variable?.name ?? port.label, types: port.types ?? ['unknown'], dataType: port.dataType })),
  });

  const { canvas } = definition;
  const connect = (from: Port, to: Port) => {
    if (!from.node.wirer.render.sealOrDiscard(from, to)) throw new Error(`Could not connect ${from.node} to ${to.node}.`);
  };
  const [entry, end] = canvas.nodes;
  [...canvas.render._wires].forEach(wire => canvas.render.removeWire(wire));
  const corner = { x: Math.min(...nodes.map(({ x }) => x)), y: Math.min(...nodes.map(({ y }) => y)) };
  const copies = canvas.pasteNodes(wirer.copyNodes(nodes), { x: entry.x + 120 + GAP, y: entry.y });
  const getCopy = ({ node, type, direction, id }: Port) =>
    copies[nodes.indexOf(node)].getPort(type === 'flow' ? `flow_${direction}` : direction, id);

  [...inputs.values()].forEach(({ wired, named }, index) => {
    const port = entry.getPort('out', index);
    wired.forEach(to => connect(port, getCopy(to)));
    if (!named.length) return;
    const variable = canvas.nameOutput(port, port.label);
    named.forEach(node => copies[nodes.indexOf(node)].onChange({ id: 'variable', value: variable.id }));
  });

  const right = Math.max(...copies.map((copy, index) => copy.x + nodes[index].cfg.width));
  const ends = flow.ends.map((from, index) => {
    const node = index ? canvas.createNode(RETURN, {}) : end;
    if (index) canvas.addNode(node);
    Object.assign(node, { y: entry.y + index * 160 });
    connect(getCopy(from), node.getPort('flow_in', 0));
    return node;
  });
  if (flow.first) connect(entry.getPort('flow_out', 0), getCopy(flow.first));
  for (const node of new Set([end, ...ends])) {
    node.x = right + GAP;
    [...outputs.keys()].forEach((port, index) => connect(getCopy(port), node.getPort('in', index)));
  }
  canvas.render.select([]);

  wirer.removeNodes(nodes.filter(node => !staying.has(node)));
  const call = wirer.createNode(CALL, { ...corner, inputs: { function: definition.id } });
  wirer.addNode(call);
  [...inputs.keys()].forEach((from, index) => connect(from, call.getPort('in', index)));
  [...outputs.values()].forEach(({ wired, variable }, index) => {
    wired.forEach(to => connect(call.getPort('out', index), to));
    if (variable) wirer.addVariable({ ...variable, source: { nodeId: call._id, port: call.getPort('out', index).id } });
  });
  if (flow.entering) connect(flow.entering, call.getPort('flow_in', 0));
  if (flow.leaving) connect(call.getPort('flow_out', 0), flow.leaving);
  wirer.render.select([call]);
  return call;
}
