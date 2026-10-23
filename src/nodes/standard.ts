import { NodeConfig } from '../Node'

const COMPARISONS = ['==', '!=', '===', '!==', '>', '>=', '<', '<='];

const nodes: Record<string, NodeConfig> = {
  'start': {
    id: 'start',
    fill: 'var(--wirer-event)',
    color: '#fff',
    ports: { data_in: 0, data_out: 0, flow_in: 1, flow_out: 1 },
    title: 'Start',
    group: 'Flow',
    icon: 'img/icon.png',
    behavior: () => 0
  },
  'delay': {
    id: 'delay',
    fill: 'var(--wirer-statement)',
    title: 'delay',
    group: 'Flow',
    ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 1 },
    portMeta: { in: [{ label: 'milliseconds', name: 'ms', types: ['number'] }] },
    onSetup (node) {
      // flows saved before values could be typed on ports
      const { value, ...inputs } = node.inputs;
      if (value !== undefined) node.inputs = { ...inputs, args: { ms: value, ...inputs.args } };
    },
    async behavior (findById, context) {
      const ms = await this.getInput(0, context);
      return new Promise(resolve => setTimeout(() => resolve(0), ms))
    }
  },
  'SourceNumber': {
    id: 'SourceNumber',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 0, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'Number',
    group: 'Values',
    portMeta: { out: [{ types: ['number'] }] },
    gui: {
      number: { label: 'Number', type: 'number' }
    },
    behavior: function() {
      return [this.inputs.number];
    }
  },
  'SourceString': {
    id: 'SourceString',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 0, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'String',
    group: 'Values',
    portMeta: { out: [{ types: ['text'] }] },
    gui: {
      text: { label: 'Text', type: 'text' }
    },
    behavior: function() {
      return [this.inputs.text];
    }
  },
  'Operation': {
    id: 'Operation',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 2, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'Operation',
    group: 'Logic',
    portMeta: {
      in: [{ label: 'a', name: 'a', types: ['unknown'] }, { label: 'b', name: 'b', types: ['unknown'] }],
    },
    onSetup (node) {
      const { op = '==' } = node.inputs;
      const options = [...COMPARISONS, '+', '-', '*', '/'];
      node.inputs = { ...node.inputs, op };
      node.gui = { op: { label: 'operation', type: 'select', options, header: `a ${op} b` } };
      const types = COMPARISONS.includes(op) ? ['boolean'] : op === '+' ? ['unknown'] : ['number'];
      Object.assign(node.getPort('out', 0), { label: 'result', types });
    },
    behavior: async function (findById, context) {
      const val1 = await this.getInput(0, context);
      const val2 = await this.getInput(1, context);

      return [eval(`${JSON.stringify(val1)} ${this.inputs.op} ${JSON.stringify(val2)}`)];
    }
  },
  'Alert': {
    id: 'Alert',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 1 },
    title: 'Alert',
    group: 'Flow',
    portMeta: { in: [{ label: 'message', name: 'message', types: ['unknown'] }] },
    behavior: async function (findById, context) {
      const value = await this.getInput(0, context);

      alert(value);

      return 0;
    }
  },
  'If': {
    id: 'If',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 2 },
    title: 'If',
    group: 'Logic',
    portMeta: {
      in: [{ label: 'condition', name: 'condition', types: ['unknown'] }],
      flow_out: [{ label: 'true' }, { label: 'false' }],
    },
    behavior: async function (findById, context) {
      const value = await this.getInput(0, context);

      return value ? 0 : 1;
    }
  },
}

export default nodes
