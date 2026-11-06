import Wirer from '../src/Wirer';
import History from '../src/History';

const catalog = { name: 'Fake', classes: { '*': { extends: [], members: {
  tone: { signatures: [{ label: 'tone(note)', params: [{ name: 'note', type: 'string' }], returns: 'number' }] },
  chord: { signatures: [{ label: 'chord(a, b)', params: [{ name: 'a', type: 'string' }, { name: 'b', type: 'string' }], returns: 'number' }] },
} } } };

let now = 0;
const settle = (ms = 2000) => { now += ms; jest.advanceTimersByTime(20); };

function setup () {
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, {});
  canvas.history = new History(canvas);
  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const wire = (from, output, to, input) => canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input));
  const flow = (from, to) => canvas.render.sealOrDiscard(from.getPort('flow_out', 0), to.getPort('flow_in', 0));
  return { canvas, add, wire, flow, start: canvas.nodes[0], history: canvas.history };
}

// connections are listed in the order they were made
const read = (canvas: Wirer) => {
  const { fluxgram, variables } = canvas.toJSON();
  const sort = list => [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return JSON.stringify([fluxgram.map(({ ports, ...node }) =>
    [node, Object.values(ports).map((list: any) => list.map(sort))]), variables]);
};

describe('history', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    jest.spyOn(console, 'debug').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation((...args) => { throw new Error(args.join(' ')); });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('every kind of edit can be undone and redone', () => {
    const { canvas, add, wire, flow, start, history } = setup();
    let call, number, other, list, set, variable, named;
    const edits = [
      () => { call = add('call', { type: 'Fake.*', member: 'chord(a, b)' }); },
      () => { number = add('SourceNumber', { number: 1 }); },
      () => { flow(start, call); },
      () => { wire(number, 0, call, 2); },
      () => { number.x = 80; number.y = 40; canvas.notify('flow'); },
      () => { variable = canvas.addVariable({ name: 'tempo', value: 120 }); },
      () => { set = add('setVariable', { variable: variable.id }); wire(number, 0, set, 0); },
      () => { canvas.updateVariable(variable.id, { name: 'speed', type: 'number' }); },
      () => { named = canvas.nameOutput(call.getPort('out', 0), 'chord'); },
      () => { other = add('getVariable', { variable: named.id }); },
      () => { list = add('list'); wire(other, 0, list, 1); },
      () => { list.addRow(); },
      () => { list.removeRow(0); },
      // the wire to the second input has nowhere to go
      () => { call.onChange({ id: 'member', value: 'tone(note)' }); },
      () => { canvas.render.removeWire(number.wires[0]); },
      // takes its name and wires with it
      () => { canvas.removeNode(call, true); },
      () => { canvas.removeVariable(variable.id); },
      () => { canvas.clearCanvas(); },
    ];

    settle();
    const states = [read(canvas)];
    for (const edit of edits) {
      edit();
      settle();
      states.push(read(canvas));
    }
    expect(new Set(states).size).toBe(edits.length + 1);

    for (let round = 0; round < 2; round++) {
      for (let index = edits.length - 1; index >= 0; index--) {
        history.undo();
        expect([index, read(canvas)]).toEqual([index, states[index]]);
        settle();
      }
      expect([history.canUndo, history.canRedo]).toEqual([false, true]);
      for (let index = 1; index <= edits.length; index++) {
        history.redo();
        expect([index, read(canvas)]).toEqual([index, states[index]]);
        settle();
      }
      expect([history.canUndo, history.canRedo]).toEqual([true, false]);
    }
    expect(canvas.render.getConnections().every(wire => wire.getNodes().every(node => canvas.nodes.includes(node)))).toBe(true);
  });

  test('typing in a field is one step until it pauses or moves on', () => {
    const { add, history } = setup();
    const node = add('Operation', { op: '+' });
    settle();
    ['C', 'C4'].forEach(text => { node.setArg('a', text); settle(100); });
    ['1', '12'].forEach(text => { node.setArg('b', text); settle(100); });
    settle();
    node.setArg('b', '123');
    settle();

    const undone = [];
    while (history.canUndo) {
      history.undo();
      undone.push(node.inputs.args);
    }
    expect(undone).toEqual([{ a: 'C4', b: '12' }, { a: 'C4' }, undefined]);
  });

  test('a new edit drops what could be redone, and loading a flow starts over', () => {
    const { canvas, add, history } = setup();
    settle();
    add('Alert');
    settle();
    history.undo();
    expect(history.canRedo).toBe(true);
    add('delay');
    settle();
    expect(history.canRedo).toBe(false);

    canvas.loadJSON(canvas.toJSON());
    settle();
    expect(history.canUndo).toBe(false);
  });

  test('unchanged nodes stay the same, so a run using them goes on', () => {
    const { canvas, add, start, history } = setup();
    const kept = add('SourceNumber', { number: 1 });
    // as in old files
    (kept as any)._id = 7;
    settle();
    const removed = add('Alert');
    settle();
    canvas.removeNode(removed, true);
    settle();
    history.undo();
    expect(canvas.nodes.slice(0, 2)).toEqual([start, kept]);
    expect(canvas.nodes[1]).toBe(kept);
    expect(canvas.getNode(removed._id)).not.toBe(removed);
  });
});
