import Wirer from '../src/Wirer';

const any = (name, extra = {}) => ({ name, type: 'any', types: ['unknown'], ...extra });
const catalog = {
  name: 'Fake',
  fields: [
    [{ name: 'volume', type: 'number', types: ['number'] }, { name: 'wave', type: 'Wave', types: ['object'], fields: 1 }],
    [{ name: 'type', type: 'string', types: ['text'], options: ['sine', 'square'] }],
  ],
  classes: {
    '*': { extends: [], members: {
      record: { signatures: [{ label: 'record(value)', params: [any('value')], returns: 'void', returnTypes: [] }] },
      all: { signatures: [{ label: 'all(values)', params: [any('values', { rest: true, types: ['list'] })], returns: 'void', returnTypes: [] }] },
      setup: { signatures: [{ label: 'setup(options)', params: [any('options', { type: 'Options', types: ['object'], fields: 0 })], returns: 'void', returnTypes: [] }] },
    } },
  },
};

function setup () {
  const root = { record: jest.fn(), all: jest.fn(), setup: jest.fn() };
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, root);
  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const call = (member, args = {}) => add('call', { type: 'Fake.*', member, args });
  const wire = (from, output, to, input) => expect(canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
  const flow = (from, output, to) => expect(canvas.render.sealOrDiscard(from.getPort('flow_out', output), to.getPort('flow_in', 0))).toBeTruthy();
  return { canvas, root, add, call, wire, flow, start: canvas.nodes[0], calls: root.record.mock.calls };
}

describe('language nodes', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  // same results as the eval that saved flows were made with
  test.each([
    ['==', '2', 2], ['!=', 1, 2], ['===', '2', 2], ['!==', '2', 2], ['>', 3, 2], ['>=', 2, 2], ['<', 'a', 'b'], ['<=', 3, 2],
    ['+', 'the result is ', 4], ['+', 2, 2], ['-', 5, -2], ['*', 3, 4], ['/', 1, 0],
  ])('operation %s on %j and %j', async (op, a, b) => {
    const { add } = setup();
    const [result] = await add('Operation', { op, args: { a, b } }).getValue(null, {});
    expect(result).toEqual(eval(`${JSON.stringify(a)} ${op} ${JSON.stringify(b)}`));
  });

  test.each([
    ['min', 3, 2, 2], ['max', 3, 2, 3], ['round', 2.5, null, 3], ['floor', 2.9, null, 2], ['abs', -2, null, 2],
    ['sqrt', 9, null, 3], ['sin', 0, null, 0], ['cos', 0, null, 1], ['pi', null, null, Math.PI],
  ])('operation %s', async (op, a, b, expected) => {
    const { add } = setup();
    const node = add('Operation', { op, args: { a, b } });
    expect(node.getPorts('in')).toHaveLength([a, b].filter(value => value !== null).length);
    expect(await node.getValue(null, {})).toEqual([expected]);
  });

  test('and, or and not give booleans, and only read what they need', async () => {
    const { canvas, add, wire } = setup();
    const run = async (op, a, b?) => (await add('Operation', { op, args: { a, b } }).getValue(null, {}))[0];
    expect([await run('and', 1, 'x'), await run('or', 0, ''), await run('not', 0)]).toEqual([true, false, true]);

    const and = add('Operation', { op: 'and', args: { a: false } });
    const broken = add('getItem');
    wire(broken, 0, and, 1);
    expect(await and.getValue(null, {})).toEqual([false]);
    and.onChange({ id: 'op', value: 'not' });
    expect(and.getPorts('in')).toHaveLength(1);
    expect(canvas.render._wires).toHaveLength(0);
  });

  test('lists leave empty rows out, and removing a row keeps the other wires and values', async () => {
    const { add, wire } = setup();
    const list = add('list', { args: { 0: 'a' } });
    list.addRow();
    list.addRow();
    wire(add('SourceNumber', { number: 7 }), 0, list, 2);
    list.setArg('3', false);
    expect(await list.getValue(null, {})).toEqual([['a', 7, false]]);

    list.removeRow(0);
    expect(list.getPorts('in').map(({ connections }) => connections.length)).toEqual([0, 1, 0]);
    expect(await list.getValue(null, {})).toEqual([[7, false]]);
  });

  test('objects know the fields of where they go, nested ones too', async () => {
    const { canvas, root, add, call, wire, flow, start } = setup();
    const target = call('setup(options)');
    const offered = canvas.listAddable(target.getPort('in', 1)).map(({ id }) => id);
    expect(offered).toContain('object');

    const options = add('object');
    wire(options, 0, target, 1);
    expect(options.cfg.rows.suggest(options)).toEqual(['volume', 'wave']);
    options.addRow('volume');
    options.addRow('wave');
    options.addRow('unused');
    options.setArg('volume', 3);
    const wave = add('object');
    wire(wave, 0, options, 1);
    wave.addRow('type');
    expect(wave.getPort('in', 0).options).toEqual(['sine', 'square']);
    wave.setArg('type', 'sine');

    flow(start, 0, target);
    await canvas.run();
    expect(root.setup).toHaveBeenCalledWith({ volume: 3, wave: { type: 'sine' } });

    canvas.loadJSON(canvas.toJSON());
    const loaded = canvas.nodes.filter(node => node._refNode === 'object')[1];
    expect(loaded.getPort('in', 0).options).toEqual(['sine', 'square']);
  });

  test('a list fills a rest parameter', async () => {
    const { canvas, root, add, call, wire, flow, start } = setup();
    const all = call('all(values)');
    wire(add('list', { args: { 0: 1, 1: 2 } }), 0, all, 1);
    flow(start, 0, all);
    await canvas.run();
    expect(root.all).toHaveBeenCalledWith(1, 2);
  });

  test('repeat runs its body in order, then goes on', async () => {
    const { canvas, add, call, wire, flow, start, calls } = setup();
    const outer = add('repeat', { args: { times: 2 } });
    const inner = add('repeat', { args: { times: 2 } });
    const sum = add('Operation', { op: '+' });
    const [delay, record] = [add('delay', { args: { ms: 1 } }), call('record(value)')];
    flow(start, 0, outer);
    flow(outer, 0, inner);
    flow(inner, 0, delay);
    flow(delay, 0, record);
    flow(outer, 1, call('record(value)', { value: 'done' }));
    const tens = add('Operation', { op: '*', args: { b: 10 } });
    wire(outer, 0, tens, 0);
    wire(tens, 0, sum, 0);
    wire(inner, 0, sum, 1);
    wire(sum, 0, record, 1);
    await canvas.run();
    expect(calls).toEqual([[0], [1], [10], [11], ['done']]);
  });

  test('for each gives the item and its index', async () => {
    const { canvas, add, call, wire, flow, start, calls } = setup();
    const each = add('forEach');
    wire(add('list', { args: { 0: 'C4', 1: 'E4' } }), 0, each, 0);
    const [item, index] = [call('record(value)'), call('record(value)')];
    wire(each, 0, item, 1);
    wire(each, 1, index, 1);
    flow(start, 0, each);
    flow(each, 0, item);
    flow(item, 0, index);
    await canvas.run();
    expect(calls).toEqual([['C4'], [0], ['E4'], [1]]);
  });

  test('repeat while reads its condition again each time', async () => {
    const { canvas, add, call, wire, flow, start, calls } = setup();
    const { id } = canvas.addVariable({ name: 'count', type: 'number', value: 0 });
    const get = add('getVariable', { variable: id });
    const isLess = add('Operation', { op: '<', args: { b: 3 } });
    const next = add('Operation', { op: '+', args: { b: 1 } });
    const [loop, record, set] = [add('while'), call('record(value)'), add('setVariable', { variable: id })];
    wire(get, 0, isLess, 0);
    wire(isLess, 0, loop, 0);
    wire(get, 0, record, 1);
    wire(get, 0, next, 0);
    wire(next, 0, set, 0);
    flow(start, 0, loop);
    flow(loop, 0, record);
    flow(record, 0, set);
    await canvas.run();
    expect(calls).toEqual([[0], [1], [2]]);
  });

  test('an endless loop leaves the page responsive and can be stopped', async () => {
    const { canvas, add, flow, start } = setup();
    flow(start, 0, add('while', { args: { condition: true } }));
    const run = canvas.run();
    await new Promise(resolve => setTimeout(resolve, 60));
    canvas.reset();
    await run;
  });

  test('break leaves only the loop it is in, and does not run after it', async () => {
    const { canvas, call, add, wire, flow, start, calls } = setup();
    const [outer, inner, check, is, leave, note, done] = [
      add('repeat', { args: { times: 2 } }), add('repeat', { args: { times: 5 } }), add('If'), add('Operation', { op: '==', args: { b: 2 } }),
      add('break'), call('record(value)'), call('record(value)', { value: 'done' }),
    ];
    flow(start, 0, outer);
    flow(outer, 0, inner);
    flow(outer, 1, done);
    flow(inner, 0, check);
    wire(inner, 0, is, 0);
    wire(is, 0, check, 0);
    flow(check, 0, leave);
    flow(check, 1, note);
    wire(inner, 0, note, 1);
    await canvas.run();
    expect(calls.flat()).toEqual([0, 1, 0, 1, 'done']);
  });

  test('break outside of a loop is an error', async () => {
    const { canvas, add, flow, start } = setup();
    const [loop, leave] = [add('repeat', { args: { times: 1 } }), add('break')];
    flow(start, 0, loop);
    flow(loop, 1, leave);
    await expect(canvas.run()).rejects.toThrow('no loop to leave');
    expect(leave.error).toContain('no loop to leave');
  });
});
