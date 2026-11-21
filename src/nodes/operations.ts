import Node, { NodeConfig } from '../Node';
import { resumable } from '../resumable';

type Operation = {
  title: 'compare' | 'math' | 'logic';
  apply: (a?: any, b?: any) => any;
  types: string[];
  /** What each input accepts, anything by default. */
  accepts?: string[];
  label?: string;
  /** Kept for saved flows, but not offered. */
  hidden?: boolean;
};

const compare = (apply: Operation['apply'], hidden = false): Operation => ({ title: 'compare', apply, types: ['boolean'], hidden });
const math = (apply: Operation['apply'], label?: string): Operation => ({ title: 'math', apply, types: ['number'], accepts: ['number'], label });

const operations: Record<string, Operation> = {
  '==': compare((a, b) => a == b),
  '!=': compare((a, b) => a != b),
  '===': compare((a, b) => a === b, true),
  '!==': compare((a, b) => a !== b, true),
  '>': compare((a, b) => a > b),
  '>=': compare((a, b) => a >= b),
  '<': compare((a, b) => a < b),
  '<=': compare((a, b) => a <= b),
  // also joins text
  '+': { title: 'math', apply: (a, b) => a + b, types: ['unknown'] },
  '-': math((a, b) => a - b),
  '*': math((a, b) => a * b),
  '/': math((a, b) => a / b),
  '%': math((a, b) => a % b),
  '**': math((a, b) => a ** b),
  'min': math((a, b) => Math.min(a, b), 'smallest of a, b'),
  'max': math((a, b) => Math.max(a, b), 'largest of a, b'),
  'round': math(a => Math.round(a), 'round a'),
  'floor': math(a => Math.floor(a), 'floor a'),
  'abs': math(a => Math.abs(a), 'abs a'),
  'sqrt': math(a => Math.sqrt(a), 'sqrt a'),
  'sin': math(a => Math.sin(a), 'sin a'),
  'cos': math(a => Math.cos(a), 'cos a'),
  'pi': math(() => Math.PI, 'pi'),
  'random': math(() => Math.random(), 'random 0 to 1'),
  'and': { title: 'logic', apply: (a, b) => !!(a && b), types: ['boolean'] },
  'or': { title: 'logic', apply: (a, b) => !!(a || b), types: ['boolean'] },
  'not': { title: 'logic', apply: a => !a, types: ['boolean'], label: 'not a' },
};

const getLabel = (op: string) => operations[op]?.label ?? `a ${op} b`;

const getPorts = (op: string) => {
  const { accepts = ['unknown'], types = ['unknown'], apply = null } = operations[op] ?? {};
  const names = ['a', 'b'].slice(0, apply?.length);
  return {
    in: names.map(name => ({ label: name, name, types: accepts })),
    out: [{ label: 'result', types }],
  };
};

const nodeMap: Record<string, NodeConfig> = {
  'Operation': {
    id: 'Operation',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 2, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'operation',
    variants: Object.entries(operations).filter(([, { hidden }]) => !hidden).map(([op, { title }]) => ({
      label: getLabel(op),
      group: title === 'math' ? 'Math' : 'Logic',
      inputs: { op },
      portMeta: getPorts(op),
    })),
    onSetup (node) {
      const { op = '==' } = node.inputs;
      const ports = getPorts(op);
      node.inputs = { ...node.inputs, op };
      node.cfg.title = operations[op]?.title ?? 'operation';
      node.gui = { op: { label: 'operation', type: 'select', options: Object.keys(operations), header: getLabel(op) } };
      node.setupPorts({ type: 'data', direction: 'in', length: ports.in.length }, 0, ports.in);
      node.setupPorts({ type: 'data', direction: 'out', length: 1 }, 0, ports.out);
    },
    behavior: resumable(function* (this: Node, findById, context) {
      const { op } = this.inputs;
      const operation = operations[op];
      if (!operation) throw new Error(`There is no operation "${op}".`);

      const a = operation.apply.length > 0 ? yield this.getInput(0, context) : undefined;
      // the second input may only be readable when the first one allows it
      if (op === 'and' && !a) return [false];
      if (op === 'or' && a) return [true];
      const b = operation.apply.length > 1 ? yield this.getInput(1, context) : undefined;
      return [operation.apply(a, b)];
    })
  },
};

export default nodeMap;
