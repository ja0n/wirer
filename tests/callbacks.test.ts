import Wirer from '../src/Wirer';

const callback = (name, callbackReturns?) => ({
  name, type: 'function', callback: [{ name: 'value', type: 'number', types: ['number'] }], callbackReturns,
});
const method = (name, param) => ({ signatures: [{ label: `${name}(callback)`, params: [param], returns: 'any' }] });

const catalog = {
  name: 'Fake',
  classes: { '*': { extends: [], members: {
    map: method('map', callback('mapping', { types: ['number'] })),
    render: method('render', callback('draw', { types: [], async: true })),
    'Tools.double': { signatures: [{
      label: 'Tools.double(value)', params: [{ name: 'value', type: 'number', types: ['number'] }], returns: 'number', returnTypes: ['number'],
    }] },
    'Tools.level': { type: 'number', types: ['number'] },
  } } },
};

function setup () {
  const events = [];
  const root = {
    map: mapping => [1, 2, 3].map(value => mapping(value)),
    async render (draw) { await draw(0); events.push('rendered'); },
    Tools: class {
      static factor = 2;
      static level = 1;
      static double (value) { return value * this.factor; }
    },
  };
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, root);
  const [start] = canvas.nodes;
  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const addMember = (verb, member, args = {}) => add(verb, { type: 'Fake.*', member, args });
  const wire = (from, output, to, input) =>
    expect(canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
  const flow = (from, output, to) =>
    expect(canvas.render.sealOrDiscard(from.getPort('flow_out', output), to.getPort('flow_in', 0))).toBeTruthy();
  const last = node => node.getPort('out', 0).last?.value;
  return { canvas, start, root, events, add, addMember, wire, flow, last };
}

describe('values returned by callbacks', () => {
  test('reach the library right away', async () => {
    const { canvas, start, add, addMember, wire, flow, last } = setup();
    const map = addMember('call', 'map(callback)');
    const [square, result] = [add('Operation', { op: '**', args: { b: 2 } }), add('return')];
    expect(map.getPort('flow_out', 1).label).toBe('on mapping: return number');
    flow(start, 0, map);
    flow(map, 1, result);
    wire(map, 1, square, 0);
    wire(square, 0, result, 0);
    await canvas.run();
    expect(last(map)).toEqual([1, 4, 9]);
  });

  test('leave loops, and nothing after them runs', async () => {
    const { canvas, start, add, addMember, wire, flow, last } = setup();
    const map = addMember('call', 'map(callback)');
    const after = jest.fn(() => 0);
    canvas.registerNode('after', { id: 'after', ports: { data_in: 0, data_out: 0, flow_in: 1, flow_out: 1 }, behavior: after });
    const [outer, inner, result] = [add('repeat', { args: { times: 5 } }), add('repeat', { args: { times: 5 } }), add('return')];
    flow(start, 0, map);
    flow(map, 1, outer);
    flow(outer, 0, inner);
    flow(inner, 0, result);
    flow(inner, 1, add('after'));
    flow(outer, 1, add('after'));
    wire(map, 1, result, 0);
    await canvas.run();
    expect(last(map)).toEqual([1, 2, 3]);
    expect(after).not.toHaveBeenCalled();
  });

  test('a callback that has to return right away cannot wait', async () => {
    const { canvas, start, add, addMember, flow } = setup();
    const map = addMember('call', 'map(callback)');
    const delay = add('delay', { args: { ms: 1 } });
    flow(start, 0, map);
    flow(map, 1, delay);
    await expect(canvas.run()).rejects.toThrow('"mapping" has to return right away');
    expect(map.error).toContain('waits');
  });

  test('a library that takes a promise waits for the flow, and hears about its errors', async () => {
    const { canvas, start, events, add, addMember, flow } = setup();
    canvas.registerNode('draw', { id: 'draw', ports: { data_in: 0, data_out: 0, flow_in: 1, flow_out: 1 },
      behavior: () => { events.push('drawn'); return 0; } });
    const render = addMember('call', 'render(callback)');
    const [delay, draw] = [add('delay', { args: { ms: 5 } }), add('draw')];
    flow(start, 0, render);
    flow(render, 1, delay);
    flow(delay, 0, draw);
    await canvas.run();
    expect(events).toEqual(['drawn', 'rendered']);

    flow(draw, 0, add('break'));
    await expect(canvas.run()).rejects.toThrow('no loop to leave');
    expect([render.error, events.length]).toEqual([undefined, 3]);
  });

  test('a return outside of a callback says what is wrong', async () => {
    const { canvas, start, add, flow } = setup();
    flow(start, 0, add('return'));
    await expect(canvas.run()).rejects.toThrow('nothing to return to');
  });
});

test('static members are called, read and set on their class', async () => {
  const { canvas, start, root, addMember, wire, flow, last } = setup();
  const [set, get, double] = [
    addMember('set', 'Tools.level', { value: 4 }), addMember('get', 'Tools.level'), addMember('call', 'Tools.double(value)'),
  ];
  flow(start, 0, set);
  flow(set, 0, double);
  wire(get, 0, double, 1);
  await canvas.run();
  expect([root.Tools.level, last(double)]).toEqual([4, 8]);

  const item = canvas.listAddable().find(({ label }) => label === 'Fake.Tools.double');
  expect(item).toMatchObject({ detail: '(value)', searchOnly: true });
});
