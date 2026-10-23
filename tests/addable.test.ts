import Wirer from '../src/Wirer';
import { search } from '../src/addable';

const object = (name, type) => ({ name, type, types: ['object'] });
const number = (name) => ({ name, type: 'number', types: ['number'] });
const signature = (label, params, returns, returnTypes) => ({ label, params, returns, returnTypes });

const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      begin: { signatures: [signature('begin()', [], 'void', [])] },
      tune: { signatures: [signature('tune(synth)', [object('synth', 'Base')], 'void', [])] },
    } },
    Base: { extends: [], members: {
      play: { signatures: [signature('play(time)', [number('time')], 'this', ['object'])] },
    } },
    Synth: {
      extends: ['Base'],
      constructors: [signature('Synth(volume)', [number('volume')], 'Synth', ['object'])],
      members: { volume: { type: 'number', types: ['number'] } },
    },
    Clock: { extends: [], members: { tick: { signatures: [signature('tick()', [], 'void', [])] } } },
  },
};

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function setup () {
  const root = { begin: jest.fn(), tune: jest.fn(), Synth: class { constructor (public volume) {} } };
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, root);
  const pick = (id, from?) => canvas.listAddable(from).find(item => item.id === id);
  return { canvas, root, pick, ids: (from?) => canvas.listAddable(from).map(({ id }) => id) };
}

describe('adding nodes', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test('lists registered nodes and library members, start only when missing', () => {
    const { canvas, ids } = setup();
    expect(ids()).toEqual(expect.arrayContaining(['SourceNumber', 'new Fake.Synth(volume)', 'call Fake.* begin()', 'call Fake.Base play(time)']));
    expect(ids()).not.toContain('start');
    canvas.removeNode(canvas.nodes[0], true);
    expect(ids()).toContain('start');
  });

  test('a wire only offers what it can go to, its own members first', () => {
    const { canvas, pick, ids } = setup();
    const synth = canvas.add(pick('new Fake.Synth(volume)'), { x: 0, y: 0 });
    const offered = ids(synth.getPort('out', 0));
    expect(offered[0]).toBe('call Fake.Synth play(time)');
    expect(offered).toEqual(expect.arrayContaining(['get Fake.Synth volume', 'set Fake.Synth volume', 'call Fake.* tune(synth)', 'Alert']));
    expect(offered).not.toContain('call Fake.Clock tick()');
    expect(offered).not.toContain('delay');

    expect(ids(synth.getPort('in', 0))).toEqual(expect.arrayContaining(['SourceNumber', 'get Fake.Synth volume']));
    expect(ids(synth.getPort('in', 0))).not.toContain('SourceString');
    expect(ids(canvas.nodes[0].getPort('flow_out', 0))).not.toContain('SourceNumber');
  });

  test('a picked node arrives connected, from an output or an input', async () => {
    const { canvas, pick } = setup();
    const synth = canvas.add(pick('new Fake.Synth(volume)'), { x: 0, y: 0 });
    const output = synth.getPort('out', 0);
    const tune = canvas.add(pick('call Fake.* tune(synth)', output), { x: 0, y: 0 }, output);
    expect(tune.getPort('in', 1).connections).toHaveLength(1);

    const input = synth.getPort('in', 0);
    const source = canvas.add(pick('SourceNumber', input), { x: 0, y: 0 }, input);
    expect(source.getPort('out', 0).connections).toHaveLength(1);
    expect(input.connections).toHaveLength(1);
    await settle();
  });

  test('module functions run without a library node', async () => {
    const { canvas, root, pick } = setup();
    const start = canvas.nodes[0].getPort('flow_out', 0);
    canvas.add(pick('call Fake.* begin()', start), { x: 0, y: 0 }, start);
    canvas.run();
    await settle();
    expect(root.begin).toHaveBeenCalledTimes(1);
  });

  test('search matches every word and puts names that start with it first', () => {
    const items = [{ label: 'Base.replay' }, { label: 'Base.play', detail: '(time)' }, { label: 'Clock.tick', searchOnly: true }];
    expect(search(items, 'play').map(({ label }) => label)).toEqual(['Base.play', 'Base.replay']);
    expect(search(items, 'play time')).toHaveLength(1);
    expect(search(items, '')).toHaveLength(2);
    expect(search(items, 'tick')).toHaveLength(1);
  });

  test('the exact name wins, and free spots do not overlap', () => {
    const items = [{ label: 'Tone.AMSynth', verb: 'new' }, { label: 'Tone.SynthPad', verb: 'new' }, { label: 'Tone.Synth', verb: 'new' }];
    expect(search(items, 'new synth').map(({ label }) => label)).toEqual(['Tone.Synth', 'Tone.SynthPad', 'Tone.AMSynth']);

    const { canvas } = setup();
    const first = canvas.getFreeSpot();
    const node = canvas.createNode('SourceNumber', first);
    canvas.addNode(node);
    const second = canvas.getFreeSpot();
    const { width, height } = node.cfg;
    expect(second.x > first.x + width || second.x + 200 < first.x || second.y > first.y + height || second.y + 120 < first.y).toBe(true);
  });
});
