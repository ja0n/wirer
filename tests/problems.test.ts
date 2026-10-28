import Wirer from '../src/Wirer';
import { formatValue } from '../src/values';

function setup () {
  const canvas = new Wirer();
  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const wire = (from, output, to, input) => canvas.render.sealOrDiscard(from.getPort('out', output), to.getPort('in', input));
  const flow = (from, output, to) => canvas.render.sealOrDiscard(from.getPort('flow_out', output), to.getPort('flow_in', 0));
  const messages = () => canvas.listProblems().map(({ node, message }) => [node?._refNode, message]);
  return { canvas, add, wire, flow, messages, start: canvas.nodes[0] };
}

describe('run feedback', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test('the error is shown on the node that caused it, inside a loop too', async () => {
    const { canvas, add, wire, flow, start, messages } = setup();
    const [loop, set, item] = [add('repeat', { args: { times: 1 } }), add('setVariable'), add('getItem', { args: { key: 0 } })];
    set.onChange({ id: 'variable', value: canvas.addVariable({ name: 'x' }).id });
    flow(start, 0, loop);
    flow(loop, 0, set);
    wire(item, 0, set, 0);
    wire(add('SourceNumber'), 0, item, 0);

    await expect(canvas.run()).rejects.toThrow('No list or object');
    expect([loop.error, set.error]).toEqual([undefined, undefined]);
    expect(messages()).toEqual([['getItem', 'No list or object reached "from".']]);

    item.setArg('key', 1);
    expect(messages()).toEqual([]);
  });

  test('missing inputs only count on nodes that a run reaches', () => {
    const { canvas, add, wire, flow, start, messages } = setup();
    const [alert, not] = [add('Alert'), add('Operation', { op: 'not' })];
    expect(messages()).toEqual([]);
    flow(start, 0, alert);
    expect(messages()).toEqual([['Alert', 'Needs a value for message.']]);
    wire(not, 0, alert, 0);
    expect(messages()).toEqual([['Operation', 'Needs a value for a.']]);
    not.setArg('a', false);
    expect(messages()).toEqual([]);

    canvas.removeNode(start, true);
    expect(messages()).toEqual([[undefined, expect.stringContaining('no Start node')]]);
  });

  test('ports remember their last value until the next run', async () => {
    const { canvas, add, wire, flow, start } = setup();
    const [loop, delay, times] = [add('repeat', { args: { times: 3 } }), add('delay'), add('Operation', { op: '*', args: { b: 2 } })];
    flow(start, 0, loop);
    flow(loop, 0, delay);
    wire(loop, 0, times, 0);
    wire(times, 0, delay, 0);
    await canvas.run();
    expect([loop.getPort('out', 0).last, times.getPort('out', 0).last]).toEqual([{ value: 2 }, { value: 4 }]);
    canvas.reset();
    expect(times.getPort('out', 0).last).toBeUndefined();
  });

  test('the running node is marked until the run is stopped', async () => {
    const { canvas, add, flow, start } = setup();
    const delay = add('delay', { args: { ms: 30 } });
    delay._el = document.createElement('div');
    flow(start, 0, delay);
    const run = canvas.run();
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(delay._el.hasAttribute('data-running')).toBe(true);

    canvas.reset();
    expect(delay._el.hasAttribute('data-running')).toBe(false);
    // the stopped run ends while a new one uses the same node
    const next = canvas.run();
    await run;
    expect(delay._el.hasAttribute('data-running')).toBe(true);
    await next;
  });

  test('listeners hear about edits until they stop', () => {
    const { canvas, add, flow, start } = setup();
    const listener = jest.fn();
    const stop = canvas.subscribe(listener, 'flow');
    flow(start, 0, add('Alert'));
    expect(listener).toHaveBeenCalled();
    stop();
    listener.mockClear();
    add('Alert');
    expect(listener).not.toHaveBeenCalled();
  });

  test.each([
    [undefined, 'no value'], [NaN, 'NaN'], ['C4', '"C4"'], [[1, 'a'], '[1,"a"]'], [new Map(), 'a Map'], [() => {}, 'a function'], [null, 'null'],
  ])('describes %p', (value, text) => {
    expect(formatValue(value)).toBe(text);
  });
});
