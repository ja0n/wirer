import type Node from './Node';
import type Wirer from './Wirer';
import { CALL, ENTRY, getDefinition, INSIDE_FAILED, RETURN } from './functions';

export type Problem = { node?: Node, message: string };

const sources = new WeakMap<object, Node>();

/** Remembers the first node an error passed through, which is the one that caused it. */
export function blame (error: any, node: Node) {
  const known = typeof error === 'object' && error !== null ? error : new Error(String(error));
  if (!sources.has(known)) sources.set(known, node);
  return known;
}

export const getSource = (error: object) => sources.get(error);

export const getMissingInputs = (node: Node) => node.getPorts('in')
  // inputs without types belong to nodes that never said what they need
  .filter((port, index) => port.types && !port.optional && !node.hasValue(index));

/** The nodes a run can reach: the flow from start, whatever it reads and the functions it calls. */
function getActiveNodes (wirer: Wirer) {
  const active = new Set<Node>();
  const queue = wirer.nodes.filter(({ _refNode }) => _refNode === 'start');
  while (queue.length) {
    const node = queue.pop();
    if (!node || active.has(node)) continue;
    active.add(node);
    for (const { connections } of [...node.getPorts('flow_out'), ...node.getPorts('in')]) {
      connections.forEach(({ nodeId }) => queue.push(node.wirer.getNode(nodeId)));
    }
    const { source } = node.wirer.getVariable(node.inputs.variable) ?? {};
    if (source) queue.push(node.wirer.getNode(source.nodeId));
    const called = node._refNode === CALL && getDefinition(node);
    // without a flow the outputs are read, and nothing leads to them from the inputs
    if (called) queue.push(...called.canvas.nodes.filter(({ _refNode }) => _refNode === ENTRY || (!called.isStep && _refNode === RETURN)));
  }
  return active;
}

function describeEntry (node: Node, active: Set<Node>) {
  const { name, isStep, canvas } = getDefinition(node);
  if (canvas.nodes.some(other => other._refNode === RETURN && active.has(other))) return undefined;
  return isStep
    ? `The function ${name} never reaches return, so nothing after it runs.`
    : `The function ${name} has no return, so it gives nothing back.`;
}

export function listProblems (wirer: Wirer): Problem[] {
  const active = getActiveNodes(wirer);
  if (!active.size) return [{ message: 'There is no Start node, so nothing can run. Add one to begin.' }];

  return wirer.getCanvases().flatMap(({ nodes }) => nodes).flatMap(node => {
    // the node inside is listed itself
    const error = node.error === INSIDE_FAILED ? undefined : node.error;
    const message = node.problem ?? error ?? (node._refNode === ENTRY && active.has(node) ? describeEntry(node, active) : undefined);
    if (message) return [{ node, message }];
    const missing = active.has(node) ? getMissingInputs(node) : [];
    return missing.length ? [{ node, message: `Needs a value for ${missing.map(({ label }) => label ?? 'its input').join(', ')}.` }] : [];
  });
}
