import Wirer from '../src/Wirer';
import History from '../src/History';
import { ENTRY, FunctionDefinition, INSIDE_FAILED, RETURN } from '../src/functions';

const number = (name: string, id = name) => ({ id, name, types: ['number'] });

const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      later: { signatures: [{ label: 'later(callback)', params: [{ name: 'callback', type: 'function', callback: [] }], returns: 'void' }] },
      map: { signatures: [{ label: 'map(callback)', params: [{ name: 'mapping', type: 'function',
        callback: [{ name: 'value', type: 'number', types: ['number'] }], callbackReturns: { types: ['number'] } }], returns: 'any' }] },
    } },
    Synth: { extends: [], members: {},
      constructors: [{ label: 'Synth(level)', params: [{ name: 'level', type: 'number', types: ['number'], optional: true }], returns: 'Synth' }] },
  },
};

function setup () {
  const log: any[] = [];
  const synths: { level: number, disposed: boolean }[] = [];
  const callbacks: (() => void)[] = [];
  const root = {
    later: (callback: () => void) => { callbacks.push(callback); },
    map: (mapping: (value: number) => any) => [1, 2, 3].map(value => mapping(value)),
    Synth: function (level: number) {
      const synth = { level, disposed: false, dispose () { synth.disposed = true; } };
      synths.push(synth);
      return synth;
    },
  };
  const canvas = new Wirer({});
  canvas.registerLibrary('Fake', catalog as any, root);
  canvas.registerNode('log', {
    id: 'log', ports: { data_in: 1, data_out: 0, flow_in: 1, flow_out: 1 }, portMeta: { in: [{ name: 'value', types: ['unknown'] }] },
    async behavior (findById, context) { log.push(await this.getInput(0, context)); return 0; },
  });
  return { canvas, start: canvas.nodes[0], log, synths, callbacks };
}

const add = (canvas: Wirer, name: string, inputs = {}) => {
  const node = canvas.createNode(name, { inputs });
  canvas.addNode(node);
  return node;
};
const flow = (from, to, port = 0) =>
  expect(from.wirer.render.sealOrDiscard(from.getPort('flow_out', port), to.getPort('flow_in', 0))).toBeTruthy();
const wire = (from, output, to, input) =>
  expect(from.wirer.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
const cut = (canvas: Wirer) => [...canvas.render._wires].forEach(item => canvas.render.removeWire(item));
const halves = ({ canvas }: FunctionDefinition) => [ENTRY, RETURN].map(name => canvas.nodes.find(({ _refNode }) => _refNode === name));
const call = (canvas: Wirer, { id }: FunctionDefinition, args = {}) => add(canvas, 'callFunction', { function: id, args });
const sum = (canvas: Wirer, args = {}) => add(canvas, 'Operation', { op: '+', args });
const connections = (node, key) => node.getPorts(key).map(port => port.connections.length);

/** Adds one to what it gets. */
function addIncrement (canvas: Wirer, isStep = true) {
  const definition = canvas.addFunction({ name: 'increment', isStep, inputs: [number('value')], outputs: [number('more')] });
  const [entry, end] = halves(definition);
  const plus = sum(definition.canvas, { b: 1 });
  wire(entry, 0, plus, 0);
  wire(plus, 0, end, 0);
  return definition;
}

beforeEach(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

describe('running functions', () => {
  test.each([true, false])('gives back its outputs, runs as a step: %s', async isStep => {
    const { canvas, start, log } = setup();
    const increment = addIncrement(canvas, isStep);
    const [first, second] = [call(canvas, increment, { value: 1 }), call(canvas, increment)];
    const [one, two] = [add(canvas, 'log'), add(canvas, 'log')];
    wire(first, 0, second, 0);
    wire(first, 0, one, 0);
    wire(second, 0, two, 0);
    const steps = isStep ? [start, first, second, one, two] : [start, one, two];
    steps.slice(1).forEach((node, index) => flow(steps[index], node));
    await canvas.run();
    expect(log).toEqual([2, 3]);
    expect(first.getPorts('flow_in')).toHaveLength(isStep ? 1 : 0);
  });

  test('its own variables start over on each call, shared ones do not', async () => {
    const { canvas, start, log } = setup();
    const shared = canvas.addVariable({ name: 'total', value: 0 });
    const count = canvas.addFunction({ name: 'count' });
    const own = count.canvas.addVariable({ name: 'own', value: 0 });
    const [entry, end] = halves(count);
    cut(count.canvas);
    let previous = entry;
    for (const { id } of [shared, own]) {
      const [read, plus, write, print] = [add(count.canvas, 'getVariable', { variable: id }), sum(count.canvas, { b: 1 }),
        add(count.canvas, 'setVariable', { variable: id }), add(count.canvas, 'log')];
      wire(read, 0, plus, 0);
      wire(plus, 0, write, 0);
      wire(write, 0, print, 0);
      flow(previous, write);
      flow(write, print);
      previous = print;
    }
    flow(previous, end);
    const repeat = add(canvas, 'repeat', { args: { times: 3 } });
    flow(start, repeat);
    flow(repeat, call(canvas, count));
    await canvas.run();
    expect(log).toEqual([1, 1, 2, 1, 3, 1]);
  });

  test('a function that calls itself keeps the values of each call apart', async () => {
    const { canvas, start, log } = setup();
    const sumTo = canvas.addFunction({ name: 'sum to', inputs: [number('n')], outputs: [number('sum')] });
    const inside = sumTo.canvas;
    const [entry, end] = halves(sumTo);
    cut(inside);
    const [compare, check, less, again, plus] = [add(inside, 'Operation', { op: '>', args: { b: 0 } }), add(inside, 'If'),
      sum(inside, { b: -1 }), call(inside, sumTo), sum(inside)];
    const stop = add(inside, RETURN, { args: { sum: 0 } });
    wire(entry, 0, compare, 0);
    wire(compare, 0, check, 0);
    wire(entry, 0, less, 0);
    wire(less, 0, again, 0);
    wire(entry, 0, plus, 0);
    wire(again, 0, plus, 1);
    wire(plus, 0, end, 0);
    flow(entry, check);
    flow(check, again, 0);
    flow(check, stop, 1);
    flow(again, end);
    const [use, print] = [call(canvas, sumTo, { n: 4 }), add(canvas, 'log')];
    wire(use, 0, print, 0);
    flow(start, use);
    flow(use, print);
    await canvas.run();
    expect(log).toEqual([10]);
  });

  test('calling itself without an end stops with a clear error', async () => {
    const { canvas, start } = setup();
    const endless = canvas.addFunction({ name: 'endless' });
    const [entry, end] = halves(endless);
    cut(endless.canvas);
    const again = call(endless.canvas, endless);
    flow(entry, again);
    flow(again, end);
    flow(start, call(canvas, endless));
    await expect(canvas.run()).rejects.toThrow('"endless" keeps calling itself');
  });

  test('an object is made once for each place, and disposed with the run', async () => {
    const { canvas, start, synths } = setup();
    const play = canvas.addFunction({ name: 'play', inputs: [number('level')] });
    const [entry, end] = halves(play);
    cut(play.canvas);
    const [synth, print] = [add(play.canvas, 'new', { member: 'Fake.Synth(level)' }), add(play.canvas, 'log')];
    wire(entry, 0, synth, 0);
    wire(synth, 0, print, 0);
    flow(entry, print);
    flow(print, end);
    const repeat = add(canvas, 'repeat', { args: { times: 3 } });
    const uses = [call(canvas, play, { level: 1 }), call(canvas, play, { level: 2 })];
    flow(start, repeat);
    flow(repeat, uses[0]);
    flow(uses[0], uses[1]);
    await canvas.run();
    expect(synths.map(({ level }) => level)).toEqual([1, 2]);
    canvas.reset();
    await Promise.resolve();
    expect(synths.every(({ disposed }) => disposed)).toBe(true);
  });

  test('the flow stops when it never reaches return', async () => {
    const { canvas, start, log } = setup();
    const stop = canvas.addFunction({ name: 'stop' });
    cut(stop.canvas);
    const [use, print] = [call(canvas, stop), add(canvas, 'log', { args: { value: 'after' } })];
    flow(start, use);
    flow(use, print);
    await canvas.run();
    expect(log).toEqual([]);
    expect(canvas.listProblems().map(({ message }) => message))
      .toEqual(['The function stop never reaches return, so nothing after it runs.']);
  });

  test('return leaves loops inside the function only', async () => {
    const { canvas, start, log } = setup();
    const once = canvas.addFunction({ name: 'once' });
    const [entry, end] = halves(once);
    cut(once.canvas);
    const [inner, print] = [add(once.canvas, 'repeat', { args: { times: 5 } }), add(once.canvas, 'log', { args: { value: 'in' } })];
    flow(entry, inner);
    flow(inner, print);
    flow(print, end);
    const repeat = add(canvas, 'repeat', { args: { times: 2 } });
    flow(start, repeat);
    flow(repeat, call(canvas, once));
    await canvas.run();
    expect(log).toEqual(['in', 'in']);
  });

  test('a callback still reads the inputs after the function returned', async () => {
    const { canvas, start, log, callbacks } = setup();
    const later = canvas.addFunction({ name: 'later', inputs: [number('value')] });
    const [entry, end] = halves(later);
    cut(later.canvas);
    const [schedule, print] = [add(later.canvas, 'call', { type: 'Fake.*', member: 'later(callback)' }), add(later.canvas, 'log')];
    wire(entry, 0, print, 0);
    flow(entry, schedule);
    flow(schedule, end);
    flow(schedule, print, 1);
    const uses = [call(canvas, later, { value: 1 }), call(canvas, later, { value: 2 })];
    flow(start, uses[0]);
    flow(uses[0], uses[1]);
    await canvas.run();
    expect(log).toEqual([]);
    callbacks.forEach(callback => callback());
    await new Promise(resolve => setTimeout(resolve));
    expect(log).toEqual([1, 2]);
  });

  test('works in a callback that has to return right away', async () => {
    const { canvas, start } = setup();
    const increment = addIncrement(canvas);
    const map = add(canvas, 'call', { type: 'Fake.*', member: 'map(callback)' });
    const [use, result] = [call(canvas, increment), add(canvas, 'return')];
    flow(start, map);
    flow(map, use, 1);
    flow(use, result);
    wire(map, 1, use, 0);
    wire(use, 0, result, 0);
    await canvas.run();
    expect(map.getPort('out', 0).last.value).toEqual([2, 3, 4]);
  });

  test('waits for the nodes inside', async () => {
    const { canvas, start, log } = setup();
    const wait = canvas.addFunction({ name: 'wait' });
    const [entry, end] = halves(wait);
    cut(wait.canvas);
    const [delay, print] = [add(wait.canvas, 'delay', { args: { ms: 5 } }), add(wait.canvas, 'log', { args: { value: 'in' } })];
    flow(entry, delay);
    flow(delay, print);
    flow(print, end);
    const [use, after] = [call(canvas, wait), add(canvas, 'log', { args: { value: 'after' } })];
    flow(start, use);
    flow(use, after);
    await canvas.run();
    expect(log).toEqual(['in', 'after']);
  });

  test('each return says where it belongs', async () => {
    const { canvas, start } = setup();
    const wrong = canvas.addFunction({ name: 'wrong' });
    const [entry, end] = halves(wrong);
    cut(wrong.canvas);
    const map = add(wrong.canvas, 'call', { type: 'Fake.*', member: 'map(callback)' });
    flow(entry, map);
    flow(map, end, 1);
    const use = call(canvas, wrong);
    flow(start, use);
    await expect(canvas.run()).rejects.toThrow('Use "return to callback" here');
    expect(use.error).toBe(INSIDE_FAILED);
    expect(canvas.listProblems().filter(({ message }) => message.includes('callback')).map(({ node }) => node)[0] === end).toBe(true);

    cut(wrong.canvas);
    flow(entry, add(wrong.canvas, 'return'));
    await expect(canvas.run()).rejects.toThrow('nothing to return to');
  });
});

describe('editing functions', () => {
  test('changing the inputs updates every use and keeps the wires', () => {
    const { canvas } = setup();
    const definition = canvas.addFunction({ name: 'mix', inputs: [number('a'), number('b'), number('c')], outputs: [number('out')] });
    const other = canvas.addFunction({ name: 'other' });
    const uses = [call(canvas, definition), call(other.canvas, definition, { b: 5 })];
    const source = add(canvas, 'SourceNumber');
    wire(source, 0, uses[0], 0);
    wire(source, 0, uses[0], 2);
    const [entry, end] = halves(definition);
    wire(entry, 2, end, 0);

    canvas.updateFunction(definition.id, { name: 'blend', inputs: [number('level', 'c'), number('b')] });
    uses.forEach(node => {
      expect(node.cfg.title).toBe('blend');
      expect(node.getPorts('in').map(({ label }) => label)).toEqual(['level', 'b']);
    });
    expect(connections(uses[0], 'in')).toEqual([1, 0]);
    expect(source.getPort('out', 0).connections).toEqual([{ nodeId: uses[0]._id, id: 0 }]);
    expect(connections(entry, 'out')).toEqual([1, 0]);
    expect(uses[1].getArg(1)).toBe(5);

    canvas.updateFunction(definition.id, { isStep: false });
    expect([uses[0].getPorts('flow_in'), entry.getPorts('flow_out'), end.getPorts('flow_in')].map(({ length }) => length)).toEqual([0, 0, 0]);
  });

  test('names stay different, and the left half cannot be deleted', () => {
    const { canvas } = setup();
    const [first, second] = [canvas.addFunction(), canvas.addFunction()];
    expect(canvas.functions.map(({ name }) => name)).toEqual(['function', 'function 2']);
    canvas.updateFunction(second.id, { name: ' ' });
    expect(canvas.getFunction(second.id).name).toBe('function 2');
    first.canvas.removeNodes([...first.canvas.nodes]);
    expect(first.canvas.nodes.map(({ _refNode }) => _refNode)).toEqual([ENTRY]);
  });

  test('deleting it leaves its uses with a problem', async () => {
    const { canvas, start } = setup();
    const definition = canvas.addFunction();
    const use = call(canvas, definition);
    flow(start, use);
    expect(canvas.getFunctionUses(definition.id)).toHaveLength(1);
    canvas.removeFunction(definition.id);
    expect(canvas.listProblems().map(({ message }) => message)).toEqual(['This function no longer exists. Delete this node.']);
    await expect(canvas.run()).rejects.toThrow('no longer exists');
  });

  test('a copy of a function that calls itself calls the copy', () => {
    const { canvas } = setup();
    const definition = canvas.addFunction({ name: 'loop' });
    call(definition.canvas, definition);
    const copy = canvas.duplicateFunction(definition.id);
    expect(copy.name).toBe('loop 2');
    expect(canvas.getFunctionUses(copy.id)).toHaveLength(1);
    expect(canvas.getFunctionUses(definition.id)).toHaveLength(1);
  });

  test('shared variables can be changed from inside, and never take a name twice', () => {
    const { canvas } = setup();
    const shared = canvas.addVariable({ name: 'level', value: 1 });
    const { canvas: inside } = canvas.addFunction();
    const node = add(inside, 'getVariable', { variable: shared.id });
    expect(inside.addVariable({ name: 'level' }).name).toBe('level 2');
    inside.updateVariable(shared.id, { name: 'volume' });
    expect(canvas.getVariable(shared.id).name).toBe('volume');
    expect(node.cfg.title).toBe('volume');
    canvas.removeVariable(shared.id);
    expect(node.problem).toContain('no longer exists');
  });

  test('inputs without a value inside a used function are problems', () => {
    const { canvas, start } = setup();
    const definition = canvas.addFunction({ name: 'say', outputs: [number('result')] });
    expect(canvas.listProblems()).toEqual([]);
    flow(start, call(canvas, definition));
    expect(canvas.listProblems().map(({ message }) => message)).toEqual(['Needs a value for result.']);
  });
});

describe('saving functions', () => {
  function build () {
    const context = setup();
    const { canvas, start } = context;
    const increment = addIncrement(canvas);
    const shared = canvas.addVariable({ name: 'offset', value: 10 });
    const twice = canvas.addFunction({ name: 'twice', inputs: [number('value')], outputs: [number('result')] });
    const [entry, end] = halves(twice);
    cut(twice.canvas);
    const [first, plus, read] = [call(twice.canvas, increment), sum(twice.canvas), add(twice.canvas, 'getVariable', { variable: shared.id })];
    wire(entry, 0, first, 0);
    wire(first, 0, plus, 0);
    wire(read, 0, plus, 1);
    wire(plus, 0, end, 0);
    flow(entry, first);
    flow(first, end);
    const [use, print] = [call(canvas, twice, { value: 1 }), add(canvas, 'log')];
    wire(use, 0, print, 0);
    flow(start, use);
    flow(use, print);
    return { ...context, increment, twice, use, print };
  }

  test('a saved flow runs the same after loading', async () => {
    const { canvas } = build();
    const saved = JSON.parse(JSON.stringify(canvas.toJSON()));
    const other = setup();
    other.canvas.loadJSON(saved);
    expect(other.canvas.toJSON()).toEqual(saved);
    await other.canvas.run();
    expect(other.log).toEqual([12]);
  });

  test('flows saved before functions still load', () => {
    const { canvas } = build();
    const { fluxgram, variables } = setup().canvas.toJSON();
    canvas.loadJSON({ fluxgram, variables });
    expect(canvas.functions).toEqual([]);
    canvas.loadJSON(fluxgram);
    expect(canvas.nodes).toHaveLength(1);
  });

  test('copying to another canvas brings the functions and what they share', async () => {
    const { canvas, use, print } = build();
    const flowCopy = JSON.parse(JSON.stringify(canvas.copyNodes([use, print])));
    const other = setup();
    const [pasted] = other.canvas.pasteNodes(flowCopy);
    expect(other.canvas.functions.map(({ name }) => name).sort()).toEqual(['increment', 'twice']);
    flow(other.start, pasted);
    await other.canvas.run();
    expect(other.log).toEqual([12]);
    other.canvas.pasteNodes(flowCopy);
    expect(other.canvas.functions).toHaveLength(2);
  });

  test('the halves cannot be pasted where they mean nothing', () => {
    const { canvas, twice } = build();
    const copy = twice.canvas.copyNodes([...twice.canvas.nodes]);
    const names = canvas.pasteNodes(copy).map(({ _refNode }) => _refNode);
    expect(names).toEqual(expect.arrayContaining(['callFunction', 'Operation']));
    expect(names).not.toEqual(expect.arrayContaining([RETURN]));
    expect(names).not.toEqual(expect.arrayContaining([ENTRY]));
  });

  test('undo and redo cover changes in and to functions', async () => {
    const { canvas, twice, increment, log } = build();
    canvas.history = new History(canvas);
    const step = () => new Promise(resolve => setTimeout(resolve, 40));
    const changes = [
      () => { twice.canvas.nodes.find(({ _refNode }) => _refNode === 'Operation').x = 500; twice.canvas.notify('flow'); },
      () => { canvas.updateFunction(twice.id, { name: 'renamed', inputs: [number('first'), number('value')] }); },
      () => { twice.canvas.addVariable({ name: 'own', value: 1 }); },
      () => { canvas.removeFunction(increment.id); },
      () => { canvas.addFunction({ name: 'more' }); },
    ];
    await step();
    const states = [canvas.toJSON()];
    for (const change of changes) {
      change();
      await step();
      states.push(canvas.toJSON());
    }
    for (const state of [...states].reverse().slice(1)) {
      canvas.history.undo();
      expect(canvas.toJSON()).toEqual(state);
    }
    await canvas.run();
    expect(log).toEqual([12]);
    for (const state of states.slice(1)) {
      canvas.history.redo();
      expect(canvas.toJSON()).toEqual(state);
    }
  });
});
