import Wirer from '../src/Wirer';

const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      make: { signatures: [{ label: 'make()', params: [], returns: 'Synth', returnTypes: ['object'] }] },
      record: { signatures: [{ label: 'record(value)', params: [{ name: 'value', type: 'any', types: ['unknown'] }], returns: 'void', returnTypes: [] }] },
      later: { signatures: [{ label: 'later(callback)', params: [{ name: 'callback', type: 'any', callback: [{ name: 'time', type: 'number', types: ['number'] }] }], returns: 'void', returnTypes: [] }] },
    } },
    Synth: { extends: [], members: { play: { signatures: [{ label: 'play()', params: [], returns: 'void', returnTypes: [] }] } } },
  },
};

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function setup () {
  const synth = { play: jest.fn() };
  const callbacks = [];
  const root = { make: jest.fn(() => synth), record: jest.fn(), later: callback => { callbacks.push(callback); } };
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, root);

  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const call = member => add('call', { type: 'Fake.*', member });
  const get = ({ id }) => add('getVariable', { variable: id });
  const set = ({ id }, value?) => add('setVariable', { variable: id, args: { value } });
  const wire = (from, output, to, input) => expect(canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
  const flow = (...nodes) => nodes.slice(1).forEach((node, index) =>
    expect(canvas.render.sealOrDiscard(nodes[index].getPort('flow_out', 0), node.getPort('flow_in', 0))).toBeTruthy());
  return { canvas, root, synth, callbacks, add, call, get, set, wire, flow, start: canvas.nodes[0] };
}

describe('variables', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test('are read and set in order, and start over on every run', async () => {
    const { canvas, root, call, get, set, wire, flow, start } = setup();
    const tempo = canvas.addVariable({ name: 'tempo', type: 'number', value: 120 });
    const pill = get(tempo);
    const [before, change, after] = [call('record(value)'), set(tempo, 90), call('record(value)')];
    wire(pill, 0, before, 1);
    wire(pill, 0, after, 1);
    flow(start, before, change, after);

    await canvas.run();
    await canvas.run();
    expect(root.record.mock.calls).toEqual([[120], [90], [120], [90]]);
  });

  test('are shared with callbacks', async () => {
    const { canvas, root, callbacks, call, get, set, wire, flow, start } = setup();
    const count = canvas.addVariable({ name: 'count', type: 'number', value: 0 });
    const [later, change, record] = [call('later(callback)'), set(count), call('record(value)')];
    flow(start, later);
    canvas.render.sealOrDiscard(later.getPort('flow_out', 1), change.getPort('flow_in', 0));
    wire(later, 1, change, 0);
    flow(change, record);
    wire(get(count), 0, record, 1);

    await canvas.run();
    callbacks[0](7);
    await settle();
    expect(root.record).toHaveBeenLastCalledWith(7);
    expect(canvas.scope.variables.get(count.id)).toBe(7);
  });

  test('keep unique names, and renaming updates the nodes', () => {
    const { canvas, get, set } = setup();
    const tempo = canvas.addVariable({ name: 'tempo' });
    expect(canvas.addVariable({ name: 'tempo' }).name).toBe('tempo 2');
    const [pill, change] = [get(tempo), set(tempo)];
    canvas.updateVariable(tempo.id, { name: ' speed ' });
    expect([pill.cfg.title, change.cfg.title]).toEqual(['speed', 'set speed']);
    canvas.updateVariable(tempo.id, { name: '  ' });
    expect(canvas.getVariable(tempo.id).name).toBe('speed');
  });

  test('constants cannot be set, deleted ones cannot be read', async () => {
    const { canvas, get, set, flow, start } = setup();
    const tempo = canvas.addVariable({ name: 'tempo', value: 1 });
    const [pill, change] = [get(tempo), set(tempo, 2)];
    flow(start, change);

    canvas.updateVariable(tempo.id, { constant: true });
    expect(canvas.listVariables().map(({ verb }) => verb)).toEqual(['get']);
    await expect(canvas.run()).rejects.toThrow('constant');
    canvas.updateVariable(tempo.id, { constant: false });
    expect(change.problem).toBeUndefined();

    canvas.removeVariable(tempo.id);
    expect(pill.problem).toMatch('no longer exists');
    await expect(canvas.run()).rejects.toThrow('no longer exists');
  });

  test('named outputs carry the type and value of the port', async () => {
    const { canvas, root, synth, call, add, get, wire, flow, start } = setup();
    const make = call('make()');
    const name = canvas.nameOutput(make.getPort('out', 0), 'synth');
    const pill = get(name);
    expect(pill.getPort('out', 0).dataType).toBe('Fake.Synth');

    const play = add('call');
    wire(pill, 0, play, 0);
    expect(play.inputs).toMatchObject({ type: 'Fake.Synth', member: 'play()' });
    flow(start, make, play);
    await canvas.run();
    expect(synth.play).toHaveBeenCalledTimes(1);
    expect(root.make).toHaveBeenCalledTimes(1);

    expect(canvas.nameOutput(make.getPort('out', 0), 'lead').id).toBe(name.id);
    canvas.removeNode(make, true);
    expect(canvas.variables).toEqual([]);
    expect(pill.problem).toBeTruthy();
  });

  test('reading a named output too early says what has to run first', async () => {
    const { canvas, call, get, wire, flow, start } = setup();
    const [make, record] = [call('make()'), call('record(value)')];
    wire(get(canvas.nameOutput(make.getPort('out', 0), 'synth')), 0, record, 1);
    flow(start, record, make);
    await expect(canvas.run()).rejects.toThrow('"synth" was read before it had a value. It comes from call Fake.make');
  });

  test('are saved with the flow, in any node order, and old flows still load', () => {
    const { canvas, call, get } = setup();
    canvas.addVariable({ name: 'tempo', type: 'number', value: 120, constant: true });
    get(canvas.nameOutput(call('make()').getPort('out', 0), 'synth'));
    const saved = canvas.toJSON();

    canvas.loadJSON({ ...saved, fluxgram: [...saved.fluxgram].reverse() });
    expect(canvas.variables).toEqual(saved.variables);
    const pill = canvas.nodes.find(node => node._refNode === 'getVariable');
    expect(pill.getPort('out', 0).dataType).toBe('Fake.Synth');
    expect(pill.problem).toBeUndefined();

    canvas.loadJSON(saved.fluxgram);
    expect(canvas.variables).toEqual([]);
    expect(canvas.nodes).toHaveLength(3);
  });
});
