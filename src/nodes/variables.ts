import Node, { NodeConfig } from '../Node';
import type Scope from '../Scope';
import { describeVariable, isReadOnly, Variable } from '../variables';
import { CALL } from '../functions';
import { resumable } from '../resumable';

// a function's own variables start over on each call
const getHolder = ({ wirer }: Node, scope: Scope, id: string) => wirer.ownsVariable(id) ? scope.frame : scope.root;

const getVariable = (node: Node): Variable => node.wirer.getVariable(node.inputs.variable);

function requireVariable (node: Node) {
  if (node.problem) throw new Error(node.problem);
  return getVariable(node);
}

const nodeMap: Record<string, NodeConfig> = {
  'getVariable': {
    id: 'getVariable',
    fill: 'var(--wirer-variable)',
    pill: true,
    ports: { data_in: 0, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'deleted variable',
    onSetup (node) {
      const variable = getVariable(node);
      const { types, dataType, problem } = describeVariable(node.wirer, variable);
      node.problem = problem;
      if (variable) node.cfg.title = variable.name;
      node.setupPorts({ type: 'data', direction: 'out', length: 1 }, 0, [{ types, dataType }]);
    },
    behavior: resumable(function* (this: Node, findById, context) {
      const { id, name, value, source } = requireVariable(this);
      const { scope } = context;
      if (!source) {
        const { variables } = getHolder(this, scope, id);
        return [variables.has(id) ? variables.get(id) : value];
      }

      const node = findById(source.nodeId);
      // results of a step and callback arguments only exist once it ran
      const isProduced = node._ports.flow_in.length > 0 || (Number(source.port) > 0 && node._refNode !== CALL);
      if (isProduced && !scope.has(node, source.port)) {
        const { from } = describeVariable(this.wirer, getVariable(this));
        throw new Error(`"${name}" was read before it had a value. It comes from ${from}, which has to run first.`);
      }
      return [yield node.getValue(findById, context, source.port)];
    })
  },
  'setVariable': {
    id: 'setVariable',
    fill: 'var(--wirer-variable)',
    ports: { data_in: 1, data_out: 1, flow_in: 1, flow_out: 1 },
    title: 'set deleted variable',
    onSetup (node) {
      const variable = getVariable(node);
      const { types, problem } = describeVariable(node.wirer, variable);
      node.problem = problem;
      if (variable) node.cfg.title = `set ${variable.name}`;
      if (variable && isReadOnly(variable)) node.problem = `${variable.name} is a constant, so it cannot be set.`;
      node.setupPorts({ type: 'data', direction: 'in', length: 1 }, 0, [{ label: 'value', name: 'value', types }]);
      node.setupPorts({ type: 'data', direction: 'out', length: 1 }, 0, [{ label: 'result', types }]);
    },
    behavior: resumable(function* (this: Node, findById, { scope, ...context }) {
      const { id } = requireVariable(this);
      const value = yield this.getInput(0, { ...context, scope });
      getHolder(this, scope, id).variables.set(id, value);
      scope.set(this, 0, value);
      return 0;
    })
  },
};

export default nodeMap;
