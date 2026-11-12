import Wirer from '../src/Wirer';
import History from '../src/History';
import type Node from '../src/Node';
import { CALL, RETURN } from '../src/functions';

const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      map: { signatures: [{ label: 'map(callback)', params: [{ name: 'mapping', type: 'function',
        callback: [{ name: 'value', type: 'number', types: ['number'] }], callbackReturns: { types: ['number'] } }], returns: 'any', returnTypes: ['list'] }] },
    } },
    Counter: { extends: [], constructors: [{ label: 'Counter()', params: [], returns: 'Counter' }], members: {
      add: { signatures: [{ label: 'add(value)', params: [{ name: 'value', type: 'number', types: ['number'] }], returns: 'number', returnTypes: ['number'] }] },
      total: { type: 'number', types: ['number'], readonly: true },
    } },
  },
};

function setup () {
  const log: any[] = [];
  const canvas = new Wirer({});
  canvas.registerLibrary('Fake', catalog as any, {
    map: (mapping: (value: number) => any) => [1, 2, 3].map(value => mapping(value)),
    Counter: class { total = 0; constructor () { log.push('made'); } add (value: number) { this.total += value; return this.total; } },
  });
  canvas.registerNode('log', {
    id: 'log', ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 1 }, portMeta: { in: [{ name: 'value', types: ['unknown'] }] },
    behavior (findById, context) { log.push(this.getInput(0, context)); return 0; },
  });
  let place = 0;
  const add = (name: string, inputs = {}) => {
    const node = canvas.createNode(name, { inputs, x: 150 * place, y: 40 * (place++ % 5) });
    canvas.addNode(node);
    return node;
  };
  const flow = (...nodes: (Node | [Node, number])[]) => nodes.slice(1).forEach((to, index) => {
    const [from, port] = [nodes[index]].flat() as [Node, number?];
    expect(canvas.render.sealOrDiscard(from.getPort('flow_out', port ?? 0), ([to].flat()[0] as Node).getPort('flow_in', 0))).toBeTruthy();
  });
  const wire = (from: Node, output: number, to: Node, input: number) =>
    expect(canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
  return { canvas, log, add, flow, wire, start: canvas.nodes[0] };
}

type Context = ReturnType<typeof setup>;

const flows: Record<string, (context: Context) => void> = {
  'a loop that changes a variable': ({ canvas, add, flow, wire, start }) => {
    const { id: variable } = canvas.addVariable({ name: 'x', value: 1 });
    const [loop, double, get, set, print, last, after] = [add('repeat', { args: { times: 3 } }), add('Operation', { op: '*', args: { b: 2 } }),
      add('getVariable', { variable }), add('setVariable', { variable }), add('log'), add('log'), add('Operation', { op: '+' })];
    wire(get, 0, double, 0);
    wire(double, 0, set, 0);
    wire(double, 0, print, 0);
    wire(get, 0, after, 0);
    wire(set, 0, after, 1);
    wire(after, 0, last, 0);
    flow(start, loop, set, print);
    flow([loop, 1], last);
  },
  'a condition that changes, and a branch that stops': ({ canvas, add, flow, wire, start }) => {
    const { id: variable } = canvas.addVariable({ name: 'x', value: 0 });
    const [loop, less, get, more, set, check, print, done] = [add('while'), add('Operation', { op: '<', args: { b: 5 } }), add('getVariable', { variable }),
      add('Operation', { op: '+', args: { b: 1 } }), add('setVariable', { variable }), add('If'), add('log'), add('log', { args: { value: 'done' } })];
    const odd = add('Operation', { op: '%', args: { b: 2 } });
    wire(get, 0, less, 0);
    wire(less, 0, loop, 0);
    wire(get, 0, more, 0);
    wire(more, 0, set, 0);
    wire(set, 0, odd, 0);
    wire(odd, 0, check, 0);
    wire(set, 0, print, 0);
    flow(start, loop, set, check, print);
    flow([loop, 1], done);
  },
  'named outputs read far away': ({ canvas, add, flow, wire, start }) => {
    const { id: variable } = canvas.addVariable({ name: 'x', value: 0 });
    const [first, second, sum] = [add('setVariable', { variable, args: { value: 3 } }), add('setVariable', { variable, args: { value: 4 } }), add('Operation', { op: '+' })];
    canvas.nameOutput(first.getPort('out', 0), 'first');
    canvas.nameOutput(sum.getPort('out', 0), 'sum');
    const read = (name: string) => add('getVariable', { variable: canvas.variables.find(variable => variable.name === name).id });
    const [one, total, prints] = [read('first'), read('sum'), [add('log'), add('log')]];
    wire(one, 0, sum, 0);
    wire(second, 0, sum, 1);
    wire(total, 0, prints[0], 0);
    wire(one, 0, prints[1], 0);
    flow(start, first, second, ...prints);
  },
  'an object used by several nodes': ({ add, flow, wire, start }) => {
    const counter = add('new', { member: 'Fake.Counter()' });
    const call = value => add('call', { type: 'Fake.Counter', member: 'add(value)', args: { value } });
    const [loop, one, two, total, print, last] = [add('repeat', { args: { times: 2 } }), call(1), call(10), add('get', { type: 'Fake.Counter', member: 'total' }), add('log'), add('log')];
    [one, two, total].forEach(node => wire(counter, 0, node, 0));
    wire(total, 0, print, 0);
    wire(two, 0, last, 0);
    flow(start, loop, one, print, two, last);
  },
  'a callback that returns': ({ add, flow, wire, start }) => {
    const [map, square, print, result, last] = [add('call', { type: 'Fake.*', member: 'map(callback)' }), add('Operation', { op: '*' }), add('log'), add('return'), add('log')];
    wire(map, 1, square, 0);
    wire(map, 1, square, 1);
    wire(square, 0, print, 0);
    wire(square, 0, result, 0);
    wire(map, 0, last, 0);
    flow(start, map, last);
    flow([map, 1], print, result);
  },
  'loops in loops, with break': ({ add, flow, wire, start }) => {
    const [outer, inner, check, more, leave, print, done] = [add('repeat', { args: { times: 2 } }), add('repeat', { args: { times: 4 } }), add('If'),
      add('Operation', { op: '>', args: { b: 1 } }), add('break'), add('log'), add('log')];
    wire(inner, 0, more, 0);
    wire(more, 0, check, 0);
    wire(inner, 0, print, 0);
    wire(outer, 0, done, 0);
    flow(start, outer, inner, check, leave);
    flow([check, 1], print);
    flow([inner, 1], done);
  },
};

const build = (name: string) => {
  const context = setup();
  flows[name](context);
  return context;
};

beforeEach(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

test.each(Object.keys(flows))('every selection runs the same or is refused: %s', async name => {
  const original = build(name);
  await original.canvas.run();
  expect(original.log.length).toBeGreaterThan(1);
  const count = original.canvas.nodes.length;

  const made = { grouped: 0, refused: 0 };
  for (let mask = 1; mask < 2 ** count; mask++) {
    const { canvas, log } = build(name);
    const selected = canvas.nodes.filter((_, index) => mask & (1 << index));
    const describe = () => `${selected.map(({ _refNode, _id }) => `${_refNode} ${_id}`).join(', ')}`;
    const before = JSON.stringify(canvas.toJSON());
    try {
      canvas.makeFunction(selected);
    } catch (error) {
      if (!/[Ss]elect|cannot be one function/.test(error.message)) throw new Error(`${describe()}: ${error.stack}`);
      if (JSON.stringify(canvas.toJSON()) !== before) throw new Error(`refused, but changed: ${describe()}`);
      made.refused++;
      continue;
    }
    made.grouped++;
    const error = await canvas.run().then(() => undefined, error => error);
    if (error || JSON.stringify(log) !== JSON.stringify(original.log)) {
      throw new Error(`${describe()}: ${error?.message ?? JSON.stringify(log)} instead of ${JSON.stringify(original.log)}`);
    }
  }
  expect(made.grouped).toBeGreaterThan(count);
}, 60000);

test('what goes in and out gets its name and type, and the node takes the place of the others', () => {
  const { canvas, add, flow, wire, start } = setup();
  const [source, set, print] = [add('SourceString', { text: 'hi' }), add('Alert'), add('log')];
  const { id: variable } = canvas.addVariable({ name: 'x', type: 'text' });
  const keep = add('setVariable', { variable });
  wire(source, 0, set, 0);
  wire(source, 0, keep, 0);
  wire(keep, 0, print, 0);
  flow(start, set, keep, print);
  const call = canvas.makeFunction([set, keep]);
  const [definition] = canvas.functions;
  expect(definition).toMatchObject({ isStep: true, inputs: [{ name: 'message', types: ['text'] }], outputs: [{ name: 'result', types: ['text'] }] });
  expect([call.x, call.y]).toEqual([set.x, Math.min(set.y, keep.y)]);
  expect(canvas.nodes.map(({ _refNode }) => _refNode)).toEqual(['start', 'SourceString', 'log', CALL]);
  expect(canvas.render.selection.map(({ _refNode }) => _refNode)).toEqual([CALL]);
  expect(canvas.listProblems()).toEqual([]);
});

test('values alone become a function without a flow', async () => {
  const { canvas, log, add, flow, wire, start } = setup();
  const [one, sum, print] = [add('SourceNumber', { number: 2 }), add('Operation', { op: '+', args: { b: 3 } }), add('log')];
  wire(one, 0, sum, 0);
  wire(sum, 0, print, 0);
  flow(start, print);
  canvas.makeFunction([sum]);
  expect(canvas.functions[0].isStep).toBe(false);
  await canvas.run();
  expect(log).toEqual([5]);
});

test('nodes entered in two places are refused', () => {
  const { canvas, add, flow, start } = setup();
  const [check, a, b] = [add('If', { args: { condition: true } }), add('log'), add('log')];
  flow(start, check, a);
  flow([check, 1], b);
  expect(() => canvas.makeFunction([a, b])).toThrow('entered in 2 places. Select nodes with one way in and one way out.');
  canvas.render.select([a, b]);
  canvas.groupSelection();
  expect(canvas.render.selectionProblem).toContain('entered in 2 places');
  canvas.render.select([a]);
  expect(canvas.render.selectionProblem).toBeUndefined();
});

test('works inside a function, except for setting its own variables', async () => {
  const { canvas, log, add, flow, start } = setup();
  const outer = canvas.addFunction({ name: 'outer' });
  const { canvas: inside } = outer;
  const { id: variable } = inside.addVariable({ name: 'own', value: 7 });
  const [entry, end] = inside.nodes;
  inside.render.removeWire(inside.render._wires[0]);
  const make = (name: string, inputs = {}) => { const node = inside.createNode(name, { inputs }); inside.addNode(node); return node; };
  const [get, set, print] = [make('getVariable', { variable }), make('setVariable', { variable, args: { value: 8 } }), make('log')];
  const seal = (from, to) => expect(inside.render.sealOrDiscard(from, to)).toBeTruthy();
  seal(get.getPort('out', 0), print.getPort('in', 0));
  [entry, set, print, end].reduce((from, to) => { seal(from.getPort('flow_out', 0), to.getPort('flow_in', 0)); return to; });
  expect(() => inside.makeFunction([set])).toThrow('Only outer has the variable own');
  inside.makeFunction([get, print]);
  expect(canvas.functions).toHaveLength(2);
  flow(start, add(CALL, { function: outer.id }));
  await canvas.run();
  expect(log).toEqual([8]);
});

test('is one undo step', async () => {
  const { canvas } = build('named outputs read far away');
  canvas.history = new History(canvas);
  const settle = () => new Promise(resolve => setTimeout(resolve, 40));
  await settle();
  const sort = flow => JSON.stringify(flow.fluxgram.map(({ id, inputs, x, y }) => [id, inputs, x, y])) + JSON.stringify(flow.variables) + flow.functions.length;
  const before = sort(canvas.toJSON());
  canvas.makeFunction(canvas.nodes.slice(1, 4));
  await settle();
  const after = sort(canvas.toJSON());
  expect(after).not.toBe(before);
  canvas.history.undo();
  expect(sort(canvas.toJSON())).toBe(before);
  expect(canvas.history.canUndo).toBe(false);
  canvas.history.redo();
  expect(sort(canvas.toJSON())).toBe(after);
});

test('a wire to the extra port adds an input or output', () => {
  const { canvas } = setup();
  const definition = canvas.addFunction({ name: 'f' });
  const { canvas: inside } = definition;
  const [entry, end] = inside.nodes;
  const connect = (from, to) => {
    inside.render.startAttach({ wrapper: from });
    inside.render.endAttach({ wrapper: to });
  };
  const sum = inside.createNode('Operation', { inputs: { op: '-' } });
  inside.addNode(sum);
  connect(entry.adder, sum.getPort('in', 0));
  connect(sum.getPort('out', 0), end.adder);
  connect(entry.adder, end.adder);
  const { inputs, outputs } = canvas.getFunction(definition.id);
  expect(inputs).toMatchObject([{ name: 'a', types: ['number'] }]);
  expect(outputs).toMatchObject([{ name: 'result', types: ['number'] }]);
  expect(entry.getPort('out', 0).connections).toHaveLength(1);
  expect(end.getPort('in', 0).connections).toHaveLength(1);

  inside.add({ refNode: 'Alert', inputs: {} }, { x: 0, y: 200 }, entry.adder);
  expect(canvas.getFunction(definition.id).inputs.map(({ name }) => name)).toEqual(['a', 'message']);
  const call = inside.createNode('console');
  inside.addNode(call);
  connect(entry.adder, call.getPort('in', 0));
  expect(canvas.getFunction(definition.id).inputs[2]).toMatchObject({ name: 'action', optional: true });
  expect(JSON.stringify(canvas.toJSON())).not.toContain('"add"');
  expect(end._refNode).toBe(RETURN);
});
