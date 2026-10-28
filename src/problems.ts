import type Node from './Node';
import type Wirer from './Wirer';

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

/** The nodes a run can reach: the flow from start, and whatever it reads. */
function getActiveNodes (wirer: Wirer) {
  const active = new Set<Node>();
  const queue = wirer.nodes.filter(({ _refNode }) => _refNode === 'start');
  while (queue.length) {
    const node = queue.pop();
    if (!node || active.has(node)) continue;
    active.add(node);
    for (const { connections } of [...node.getPorts('flow_out'), ...node.getPorts('in')]) {
      connections.forEach(({ nodeId }) => queue.push(wirer.getNode(nodeId)));
    }
    const { source } = wirer.getVariable(node.inputs.variable) ?? {};
    if (source) queue.push(wirer.getNode(source.nodeId));
  }
  return active;
}

export function listProblems (wirer: Wirer): Problem[] {
  const active = getActiveNodes(wirer);
  if (!active.size) return [{ message: 'There is no Start node, so nothing can run. Add one to begin.' }];

  return wirer.nodes.flatMap(node => {
    const message = node.problem ?? node.error;
    if (message) return [{ node, message }];
    const missing = active.has(node) ? getMissingInputs(node) : [];
    return missing.length ? [{ node, message: `Needs a value for ${missing.map(({ label }) => label ?? 'its input').join(', ')}.` }] : [];
  });
}
