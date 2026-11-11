import Wirer from '../src/Wirer';

const signature = (label, params, returns) => ({ label, params, returns });
const param = (name, extra = {}) => ({ name, type: 'any', ...extra });

const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      getClock: { signatures: [signature('getClock()', [], 'Clock')] },
      record: { signatures: [signature('record(a, b, c)', [param('a'), param('b'), param('c')], 'number')] },
    } },
    Base: { extends: [], members: {
      connect: { signatures: [signature('connect()', [], 'this')] },
    } },
    Synth: {
      extends: ['Base'],
      constructors: [signature('Synth(volume)', [param('volume')], 'Synth')],
      members: {
        volume: { type: 'number' },
        clock: { type: 'Clock', readonly: true },
      },
    },
    Clock: { extends: [], members: {
      schedule: { signatures: [signature(
        'schedule(callback, time)',
        [param('callback', { callback: [{ name: 'time', type: 'number' }] }), param('time')],
        'number',
      )] },
    } },
  },
};

const RECORD = { type: 'Fake.*', member: 'record(a, b, c)' };

function setup () {
  const clock = { callbacks: [], schedule (callback) { this.callbacks.push(callback); return 7; }, dispose: jest.fn() };
  const created = [];
  class Synth {
    dispose = jest.fn();
    clock = clock;
    connect = jest.fn(() => this);
    constructor (public volume) { created.push(this); }
  }
  const root = { Synth, getClock: jest.fn(() => clock), record: jest.fn((...args) => args.length) };

  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, root);
  const [start] = canvas.nodes;

  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const wire = (from, output, to, input) =>
    expect(canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input))).toBeTruthy();
  const flow = (...nodes) => nodes.slice(1).forEach((node, index) =>
    expect(canvas.render.sealOrDiscard(nodes[index].getPort('flow_out', 0), node.getPort('flow_in', 0))).toBeTruthy());

  return { canvas, start, root, clock, created, add, wire, flow };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('library nodes', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test('creates an object once per run and disposes only that object', async () => {
    const { canvas, start, root, clock, created, add, wire, flow } = setup();
    const synth = add('new', { member: 'Fake.Synth(volume)' });
    const first = add('call');
    const second = add('call');
    const lib = add('lib');
    const getClock = add('call');
    wire(synth, 0, first, 0);
    wire(synth, 0, second, 0);
    wire(lib, 0, getClock, 0);
    flow(start, first, second, getClock);

    await canvas.run();
    expect(created).toHaveLength(1);
    expect(created[0].connect).toHaveBeenCalledTimes(2);
    expect(root.getClock).toHaveBeenCalledTimes(1);

    await canvas.run();
    expect(created).toHaveLength(2);
    expect(created[0].dispose).toHaveBeenCalledTimes(1);
    expect(created[1].dispose).not.toHaveBeenCalled();
    expect(clock.dispose).not.toHaveBeenCalled();
  });

  test('wiring picks the type without running anything, and passes type changes on', () => {
    const { root, created, add, wire } = setup();
    const lib = add('lib');
    const call = add('call');
    const next = add('call');
    wire(lib, 0, call, 0);
    expect(call.inputs).toEqual({ type: 'Fake.*', member: 'getClock()' });

    wire(call, 0, next, 0);
    expect(next.inputs).toEqual({ type: 'Fake.Clock', member: 'schedule(callback, time)' });

    const synth = add('new', { member: 'Fake.Synth(volume)' });
    const get = add('get', { member: 'clock' });
    const last = add('call');
    wire(synth, 0, get, 0);
    wire(get, 0, last, 0);
    expect(get.inputs).toEqual({ type: 'Fake.Synth', member: 'clock' });
    expect(last.inputs.type).toBe('Fake.Clock');

    const inherited = add('call');
    wire(synth, 0, inherited, 0);
    expect(inherited.inputs.member).toBe('connect()');
    expect(inherited.getPort('out', 0).dataType).toBe('Fake.Synth');

    expect(root.getClock).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);
  });

  test('a call result is read without calling again; gets, sets and skips missing arguments', async () => {
    const { canvas, start, root, created, add, wire, flow } = setup();
    const lib = add('lib');
    const synth = add('new', { member: 'Fake.Synth(volume)' });
    const five = add('SourceNumber', { number: 5 });
    const set = add('set', { type: 'Fake.Synth', member: 'volume' });
    const get = add('get', { type: 'Fake.Synth', member: 'volume' });
    const first = add('call', RECORD);
    const second = add('call', RECORD);
    wire(synth, 0, set, 0);
    wire(five, 0, set, 1);
    wire(synth, 0, get, 0);
    wire(lib, 0, first, 0);
    wire(get, 0, first, 2);
    wire(lib, 0, second, 0);
    wire(first, 0, second, 1);
    flow(start, set, first, second);

    await canvas.run();
    expect(created[0].volume).toBe(5);
    expect(root.record.mock.calls).toEqual([[undefined, 5], [2]]);
  });

  test('callbacks run their own flow, even several at once, until the run is reset', async () => {
    const { canvas, start, root, clock, add, wire, flow } = setup();
    const lib = add('lib');
    const getClock = add('call', { type: 'Fake.*', member: 'getClock()' });
    const schedule = add('call', { type: 'Fake.Clock', member: 'schedule(callback, time)' });
    const record = add('call', RECORD);
    const after = add('call', RECORD);
    wire(lib, 0, getClock, 0);
    wire(getClock, 0, schedule, 0);
    wire(lib, 0, record, 0);
    wire(schedule, 1, record, 1);
    wire(schedule, 0, record, 2);
    wire(lib, 0, after, 0);
    wire(record, 0, after, 1);
    flow(start, getClock, schedule);
    canvas.render.sealOrDiscard(schedule.getPort('flow_out', 1), record.getPort('flow_in', 0));
    flow(record, after);

    await canvas.run();
    expect(root.record).not.toHaveBeenCalled();

    clock.callbacks[0](10);
    clock.callbacks[0](20);
    await settle();
    // each callback keeps its own time and still sees the result of `schedule`
    expect(root.record.mock.calls.filter(args => args.length === 2)).toEqual([[10, 7], [20, 7]]);
    expect(root.record.mock.calls.filter(args => args.length === 1)).toEqual([[2], [2]]);

    canvas.reset();
    clock.callbacks[0](30);
    await settle();
    expect(root.record).toHaveBeenCalledTimes(4);
  });

  test('saved flows load in any node order', () => {
    const { canvas, start, add, wire, flow } = setup();
    const lib = add('lib');
    const getClock = add('call', { type: 'Fake.*', member: 'getClock()' });
    const schedule = add('call', { type: 'Fake.Clock', member: 'schedule(callback, time)' });
    const time = add('SourceNumber', { number: 1 });
    wire(lib, 0, getClock, 0);
    wire(getClock, 0, schedule, 0);
    wire(time, 0, schedule, 1);
    flow(start, getClock, schedule);
    canvas.render.sealOrDiscard(schedule.getPort('flow_out', 1), getClock.getPort('flow_in', 0));

    const wires = canvas.render.getConnections().length;
    const { fluxgram } = canvas.toJSON();
    const loaded = new Wirer();
    loaded.registerLibrary('Fake', catalog, {});
    loaded.loadJSON([...fluxgram].reverse());

    expect(loaded.render.getConnections()).toHaveLength(wires);
    expect(loaded.getNode(schedule._id).inputs).toEqual(schedule.inputs);
  });

  test('saved flows name their nodes, without the code they run', async () => {
    const double = { id: 'double', ports: { data_in: 1, data_out: 1, flow_in: 0, flow_out: 0 },
      behavior: async function (getNode, context) { return [2 * await this.getInput(0, context)]; } };
    const { canvas, start, add, wire, flow } = setup();
    canvas.registerNode('double', double);
    const [value, doubled, record] = [add('SourceNumber', { number: 4 }), add('double'), add('call', RECORD)];
    wire(add('lib'), 0, record, 0);
    wire(value, 0, doubled, 0);
    wire(doubled, 0, record, 1);
    flow(start, record);

    const saved = JSON.stringify(canvas.toJSON());
    expect(Object.keys(JSON.parse(saved))).toEqual(['fluxgram', 'variables', 'functions']);
    expect(saved).not.toMatch(/function\b|=>/);

    const other = setup();
    other.canvas.registerNode('double', double);
    other.canvas.loadJSON(JSON.parse(saved));
    await other.canvas.run();
    expect(other.root.record).toHaveBeenCalledWith(8);
  });

  test('nodes say when their library or member is missing', () => {
    const { canvas, add } = setup();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    add('call', RECORD);
    add('new', { member: 'Fake.Synth(volume)' });
    add('call');
    expect(canvas.listProblems()).toEqual([]);

    add('call', { type: 'Fake.Clock', member: 'gone()' });
    add('call', { type: 'Other.Synth', member: 'play()' });
    add('new', { member: 'Other.Synth()' });
    add('lib', { library: 'Other' });
    expect(canvas.listProblems().map(({ message }) => message)).toEqual([
      expect.stringContaining('"Fake.Clock.gone()" does not exist'),
      ...Array(3).fill(expect.stringContaining('"Other" is not registered')),
    ]);
  });
});
