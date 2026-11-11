import Node, { NodeConfig } from '../Node'
import { resumable } from '../resumable';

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
    behavior: resumable(function* (this: Node, findById, context) {
      const ms = yield this.getInput(0, context);
      return new Promise(resolve => setTimeout(() => resolve(0), ms))
    })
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
  'SourceBoolean': {
    id: 'SourceBoolean',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 0, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'True or false',
    group: 'Values',
    inputs: { value: true },
    portMeta: { out: [{ types: ['boolean'] }] },
    gui: {
      value: { label: 'Value', type: 'boolean' }
    },
    behavior: function() {
      return [this.inputs.value];
    }
  },
  'Alert': {
    id: 'Alert',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 1 },
    title: 'Alert',
    group: 'Flow',
    portMeta: { in: [{ label: 'message', name: 'message', types: ['unknown'] }] },
    behavior: resumable(function* (this: Node, findById, context) {
      const value = yield this.getInput(0, context);

      alert(value);

      return 0;
    })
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
    behavior: resumable(function* (this: Node, findById, context) {
      const value = yield this.getInput(0, context);

      return value ? 0 : 1;
    })
  },
  'return': {
    id: 'return',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 0 },
    title: 'return to callback',
    group: 'Flow',
    portMeta: { in: [{ label: 'value', name: 'value', types: ['unknown'], optional: true }] },
    behavior: resumable(function* (this: Node, findById, context) {
      const { callback } = context.scope;
      if (!callback || callback.isFunction) throw new Error('Connect this to a callback of a library node, there is nothing to return to here.');
      callback.returned = { value: yield this.getInput(0, context) };
    })
  },
}

export default nodes
