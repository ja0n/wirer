import type Node from '../Node';
import type { NodeConfig } from '../Node';
import { resumable } from '../resumable';

const ACTIONS = ['log', 'info', 'warn', 'error'];

function parseSaved (value: any) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

const nodeMap: Record<string, NodeConfig> = {
  'console': {
    id: 'console',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 2, data_out: 0, flow_in: 1, flow_out: 1 },
    title: 'console',
    group: 'Flow',
    portMeta: {
      in: [
        { label: 'action', name: 'op', types: ['text'], options: ACTIONS, optional: true },
        { label: 'value', name: 'value', types: ['unknown'] },
      ],
    },
    onSetup (node) {
      // flows saved before values could be typed on ports kept them as JSON
      const { op, value, ...inputs } = node.inputs;
      if (op === undefined && value === undefined) return;
      node.inputs = { ...inputs, args: { op: op || undefined, value: parseSaved(value), ...inputs.args } };
    },
    behavior: resumable(function* (this: Node, findById, context) {
      const op = (yield this.getInput(0, context)) ?? 'log';
      if (!ACTIONS.includes(op)) throw new Error(`There is no action "${op}".`);
      console[op](yield this.getInput(1, context));
      return 0;
    })
  },
  'readQuestion': {
    id: 'readQuestion',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 1, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'read question',
    group: 'Values',
    portMeta: {
      in: [{ label: 'message', name: 'message', types: ['text'] }],
      out: [{ label: 'answer', types: ['text'] }],
    },
    onSetup (node) {
      const { message, ...inputs } = node.inputs;
      if (message !== undefined) node.inputs = { ...inputs, args: { message, ...inputs.args } };
    },
    behavior: resumable(function* (this: Node, findById, context) {
      const message = (yield this.getInput(0, context)) ?? '';
      if (typeof prompt === 'function') return [prompt(message) ?? ''];

      // only exists in Node.js, bundlers must leave it alone
      const { createInterface } = yield import(/* webpackIgnore: true */ 'readline');
      return new Promise(resolve => {
        const reader = createInterface({ input: process.stdin, output: process.stdout });
        let answer = '';
        // also closes without an answer, when the input ends
        reader.on('close', () => resolve([answer]));
        reader.question(message, text => {
          answer = text;
          reader.close();
        });
      });
    })
  },
};

export default nodeMap;
