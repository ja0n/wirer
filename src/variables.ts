import type Node from './Node';
import type Wirer from './Wirer';
import type Port from './Port';

export type VariableType = 'number' | 'text' | 'boolean' | 'any';

export type Variable = {
  id: string;
  name: string;
  type?: VariableType;
  /** What it holds when a run starts. */
  value?: any;
  constant?: boolean;
  /** Set on named outputs, which read a port instead of holding a value. */
  source?: { nodeId: string, port: string | number };
};

export const fullName = (node: Node) =>
  [node.cfg.title, ...Object.values(node.gui).map(({ header }) => header)].filter(Boolean).join(' ');

/** What a port that reads the variable carries, and why it cannot be read. */
export function describeVariable (wirer: Wirer, variable?: Variable) {
  if (!variable) return { problem: 'This variable no longer exists. Delete this node.' };
  const { source, type = 'any' } = variable;
  if (!source) return { types: [type === 'any' ? 'unknown' : type] };

  const node = wirer.getNode(source.nodeId);
  const port: Port = node?.getPort('out', source.port);
  if (!port) return { problem: 'The output with this name no longer exists.' };
  return { types: port.types, dataType: port.dataType, from: `${fullName(node)}, ${port.label ?? 'output'}` };
}

export function isReadOnly ({ constant, source }: Variable) {
  return !!(constant || source);
}
