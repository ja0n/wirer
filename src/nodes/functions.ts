import Node, { NodeConfig } from '../Node';
import type Scope from '../Scope';
import { CALL, ENTRY, getDefinition, INSIDE_FAILED, RETURN, toPorts } from '../functions';
import { DataPort } from '../ports';
import { getSource } from '../problems';
import { resumable } from '../resumable';

type Context = Record<any, any> & { scope: Scope };

const FILL = 'var(--wirer-function)';
const NO_PORTS = { data_in: 0, data_out: 0, flow_in: 0, flow_out: 0 };

function requireDefinition (node: Node) {
  if (node.problem) throw new Error(node.problem);
  return getDefinition(node);
}

function setupAdder (node: Node, direction: 'in' | 'out', label: string) {
  node.adder ??= Object.assign(new DataPort({ node, id: 'add', direction }), { isAdder: true, label });
}

const setupFlow = (node: Node, direction: string, hasFlow: boolean) =>
  node.setupPorts({ type: 'flow', direction, length: hasFlow ? 1 : 0 });

const nodeMap: Record<string, NodeConfig> = {
  [CALL]: {
    id: CALL,
    fill: FILL,
    ports: NO_PORTS,
    title: 'deleted function',
    onSetup (node) {
      const definition = getDefinition(node);
      // the ports stay, so undoing the deletion finds the wires in place
      node.problem = definition ? undefined : 'This function no longer exists. Delete this node.';
      if (!definition) return;
      const { name, isStep, inputs, outputs } = definition;
      node.cfg.title = name;
      node.setupNamedPorts('in', toPorts(inputs));
      node.setupNamedPorts('out', toPorts(outputs));
      setupFlow(node, 'in', isStep);
      setupFlow(node, 'out', isStep);
    },
    behavior: resumable(function* (this: Node, findById, context: Context) {
      const { name, canvas, isStep, inputs, outputs } = requireDefinition(this);
      const scope = context.scope.enter(this, name);
      const entry = canvas.nodes.find(({ _refNode }) => _refNode === ENTRY);
      for (const index of inputs.keys()) scope.set(entry, index, yield this.getInput(index, context));

      const inside = { ...context, scope };
      try {
        if (isStep) {
          yield canvas.runFrom(entry, inside);
          const { returned } = scope.callback;
          // the flow ended inside, like in a loop
          if (!returned) return undefined;
          returned.value.forEach((value, index) => context.scope.set(this, index, value));
          return 0;
        }

        const end = canvas.nodes.find(({ _refNode }) => _refNode === RETURN);
        const values = [];
        for (const index of outputs.keys()) values.push(yield end?.getInput(index, inside));
        return values;
      } catch (error) {
        const source = getSource(error);
        if (source && source.wirer !== this.wirer && !scope.root.cancelled) this.fail(INSIDE_FAILED);
        throw error;
      }
    })
  },
  [ENTRY]: {
    id: ENTRY,
    fill: FILL,
    ports: NO_PORTS,
    title: 'function',
    onSetup (node) {
      const { name, isStep, inputs } = getDefinition(node);
      node.cfg.title = name;
      node.setupNamedPorts('out', toPorts(inputs));
      setupAdder(node, 'out', 'input');
      setupFlow(node, 'out', isStep);
    },
    behavior: () => 0
  },
  [RETURN]: {
    id: RETURN,
    fill: FILL,
    ports: NO_PORTS,
    title: 'return',
    onSetup (node) {
      const { isStep, outputs } = getDefinition(node);
      node.setupNamedPorts('in', toPorts(outputs));
      setupAdder(node, 'in', 'output');
      setupFlow(node, 'in', isStep);
    },
    behavior: resumable(function* (this: Node, findById, context: Context) {
      const { name, outputs } = getDefinition(this);
      const { callback } = context.scope;
      if (!callback?.isFunction) throw new Error(`This is inside a callback, which "${name}" does not wait for. Use "return to callback" here.`);
      const value = [];
      for (const index of outputs.keys()) value.push(yield this.getInput(index, context));
      callback.returned = { value };
    })
  },
};

export default nodeMap;
