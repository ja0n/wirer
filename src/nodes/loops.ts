import Node, { NodeConfig } from '../Node';
import Scope from '../Scope';
import { resumable } from '../resumable';

type Context = Record<any, any> & { scope: Scope };

const FRAME = 16;
const LOOP_PORTS = { data_in: 1, data_out: 1, flow_in: 1, flow_out: 2 };
const FLOW_LABELS = [{ label: 'each time' }, { label: 'done' }];

/** Runs the first flow output until `next` returns nothing, and continues on the second. */
function* runLoop (node: Node, context: Context, next: (index: number) => any) {
  const [body] = node.getPort('flow_out', 0).connections;
  let paused = Date.now();

  for (let index = 0; !context.scope.root.cancelled; index++) {
    const outputs = yield next(index);
    if (!outputs) break;

    if (body) {
      const scope = new Scope(context.scope);
      scope.ended = false;
      outputs.forEach((value, id) => scope.set(node, id, value));
      yield node.wirer.runFrom(node.wirer.getNode(body.nodeId), { ...context, scope });
      if (scope.ended || scope.callback?.returned) break;
    }
    // a long loop would freeze the page, stop button included
    if (!context.scope.callback?.immediate && Date.now() - paused > FRAME) {
      yield new Promise(resolve => setTimeout(resolve));
      paused = Date.now();
    }
  }
  return 1;
}

const nodeMap: Record<string, NodeConfig> = {
  'repeat': {
    id: 'repeat',
    fill: 'var(--wirer-statement)',
    ports: LOOP_PORTS,
    title: 'repeat',
    group: 'Loops',
    portMeta: {
      in: [{ label: 'times', name: 'times', types: ['number'] }],
      out: [{ label: 'index', types: ['number'] }],
      flow_out: FLOW_LABELS,
    },
    behavior: resumable(function* (this: Node, findById, context: Context) {
      const times = Number(yield this.getInput(0, context));
      if (Number.isNaN(times)) throw new Error('"times" has to be a number.');
      return yield* runLoop(this, context, index => index < times && [index]);
    })
  },
  'while': {
    id: 'while',
    fill: 'var(--wirer-statement)',
    ports: LOOP_PORTS,
    title: 'repeat while',
    group: 'Loops',
    portMeta: {
      in: [{ label: 'condition', name: 'condition', types: ['boolean'] }],
      out: [{ label: 'index', types: ['number'] }],
      flow_out: FLOW_LABELS,
    },
    behavior: resumable(function* (this: Node, findById, context: Context) {
      const node = this;
      return yield* runLoop(this, context, resumable(function* (index) { return (yield node.getInput(0, context)) && [index]; }));
    })
  },
  'forEach': {
    id: 'forEach',
    fill: 'var(--wirer-statement)',
    ports: { ...LOOP_PORTS, data_out: 2 },
    title: 'for each',
    group: 'Loops',
    portMeta: {
      in: [{ label: 'list', types: ['list'] }],
      out: [{ label: 'item', types: ['unknown'] }, { label: 'index', types: ['number'] }],
      flow_out: FLOW_LABELS,
    },
    behavior: resumable(function* (this: Node, findById, context: Context) {
      const list = yield this.getInput(0, context);
      if (!list?.[Symbol.iterator]) throw new Error('No list reached "list".');
      const items = [...list];
      return yield* runLoop(this, context, index => index < items.length && [items[index], index]);
    })
  },
  'break': {
    id: 'break',
    fill: 'var(--wirer-statement)',
    ports: { data_in: 0, data_out: 0, flow_in: 1, flow_out: 0 },
    title: 'break loop',
    group: 'Loops',
    behavior (findById, { scope }: Context) {
      if (scope.ended === undefined) throw new Error('Connect this to "each time" of a loop, there is no loop to leave here.');
      scope.ended = true;
    }
  },
};

export default nodeMap;
