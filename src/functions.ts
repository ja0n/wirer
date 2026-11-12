import type Wirer from './Wirer';
import type Node from './Node';
import type { PortMeta } from './Node';

/** An input or output. The id stays when it is renamed, so wires and typed values do too. */
export type Param = Pick<PortMeta, 'types' | 'dataType' | 'optional'> & { id: string, name: string };

export type FunctionSettings = {
  name: string;
  /** Runs when the flow reaches it, otherwise it only computes a value when one is read. */
  isStep: boolean;
  inputs: Param[];
  outputs: Param[];
};

export type FunctionDefinition = FunctionSettings & {
  id: string;
  /** Its nodes, wires and own variables. */
  canvas: Wirer;
};

export type SavedFunction = Omit<FunctionDefinition, 'canvas'> & { fluxgram: any[], variables: any[] };

export const CALL = 'callFunction';
export const ENTRY = 'functionInputs';
export const RETURN = 'functionReturn';

export const INSIDE_FAILED = 'Something inside failed. Open it to see.';

/** The function that the node calls, or is a half of. */
export function getDefinition ({ _refNode, wirer, inputs }: Node): FunctionDefinition | undefined {
  return _refNode === CALL ? wirer.getFunction(inputs.function) : wirer.definition;
}

export const toPorts = (params: Param[]): PortMeta[] =>
  params.map(({ id, name, types, dataType, optional }) => ({ name: id, label: name, types, dataType, optional }));

/** The functions that the nodes call, and the ones that those call. */
export function listCalled (nodes: Node[], found: FunctionDefinition[] = []): FunctionDefinition[] {
  for (const node of nodes) {
    const definition = node._refNode === CALL && getDefinition(node);
    if (!definition || found.includes(definition)) continue;
    found.push(definition);
    listCalled(definition.canvas.nodes, found);
  }
  return found;
}
