import Node, { NodeConfig } from '../Node';
import { getFields } from './library';
import { resumable } from '../resumable';

/** Rows without a value are left out. */
function* readRows (node: Node, context) {
  const entries: [string, any][] = [];
  for (const [index, name] of node.getRows().entries()) {
    if (node.hasValue(index)) entries.push([name, yield node.getInput(index, context)]);
  }
  return entries;
}

/** The fields of the parameter that the object goes to. */
function getTargetFields (node: Node) {
  const [connection] = node.getPort('out', 0).connections;
  const target = connection && node.wirer.getNode(connection.nodeId)?.getPort('in', connection.id);
  return getFields(node.wirer, target?.fields);
}

const nodeMap: Record<string, NodeConfig> = {
  'list': {
    id: 'list',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 2, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'List',
    group: 'Values',
    inputs: { rows: ['0', '1'] },
    portMeta: { out: [{ types: ['list'] }] },
    rows: { label: 'Add item' },
    onSetup (node) {
      const rows = node.getRows();
      // rows keep their name when others are removed, so their value stays with them
      node.setupPorts({ type: 'data', direction: 'in', length: rows.length }, 0,
        rows.map((name, index) => ({ label: String(index), name, types: ['unknown'], optional: true })));
    },
    behavior: resumable(function* (this: Node, findById, context) {
      return [(yield* readRows(this, context)).map(([, value]) => value)];
    })
  },
  'object': {
    id: 'object',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 0, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'Object',
    group: 'Values',
    inputs: { rows: [] },
    portMeta: { out: [{ types: ['object'], dataType: 'object' }] },
    rows: {
      label: 'Add field',
      suggest: node => getTargetFields(node).map(({ name }) => name).filter(name => !node.getRows().includes(name)),
    },
    onAttach: node => node.setup(),
    onSetup (node) {
      const fields = getTargetFields(node);
      const rows = node.getRows();
      node.setupPorts({ type: 'data', direction: 'in', length: rows.length }, 0, rows.map(name => {
        const { types = ['unknown'], type, options, fields: nested } = fields.find(field => field.name === name) ?? {};
        return { label: name, name, types, dataType: type, options, fields: nested, optional: true };
      }));
    },
    behavior: resumable(function* (this: Node, findById, context) {
      return [Object.fromEntries(yield* readRows(this, context))];
    })
  },
  'getItem': {
    id: 'getItem',
    fill: 'var(--wirer-expression)',
    ports: { data_in: 2, data_out: 1, flow_in: 0, flow_out: 0 },
    title: 'get item',
    group: 'Values',
    portMeta: {
      in: [
        { label: 'from', types: ['list', 'object'] },
        { label: 'index or field', name: 'key', types: ['text', 'number'] },
      ],
      out: [{ label: 'item', types: ['unknown'] }],
    },
    behavior: resumable(function* (this: Node, findById, context) {
      const from = yield this.getInput(0, context);
      if (from == null) throw new Error('No list or object reached "from".');
      return [from[yield this.getInput(1, context)]];
    })
  },
};

export default nodeMap;
