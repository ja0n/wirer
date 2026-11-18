import Wirer from '../src/Wirer';
import History from '../src/History';

const SIZE = { width: 100, height: 80 };

function setup () {
  const canvas = new Wirer();
  const add = (name: string, x = 0, y = 0) => {
    const node = canvas.createNode(name, { x, y });
    canvas.addNode(node);
    Object.assign(node.cfg, SIZE);
    return node;
  };
  const connect = (from, to) => expect(canvas.render.sealOrDiscard(from, to)).toBeTruthy();
  const flow = (from, output, to) => connect(from.getPort('flow_out', output), to.getPort('flow_in', 0));
  const wire = (from, to, input = 0) => connect(from.getPort('out', 0), to.getPort('in', input));
  return { canvas, add, flow, wire };
}

const expectNoOverlap = ({ nodes }: Wirer) => nodes.forEach((a, index) => nodes.slice(index + 1).forEach(b => {
  expect(Math.abs(a.x - b.x) >= SIZE.width || Math.abs(a.y - b.y) >= SIZE.height).toBe(true);
}));

test('steps are in one line from the corner where the flow was, with values below', () => {
  const { canvas, add, flow, wire } = setup();
  const [value, last, first] = [add('SourceString', 300, 20), add('Alert', 10, 500), add('start', 700, 90)];
  flow(first, 0, last);
  wire(value, last);
  canvas.arrange();
  expect(first).toMatchObject({ x: 10, y: 20 });
  expect(last.y).toBe(20);
  expect(last.x).toBeGreaterThan(first.x + SIZE.width);
  expect(value.x).toBe(first.x);
  expect(value.y).toBeGreaterThan(first.y + SIZE.height);
});

test('branches and values follow the order of the ports', () => {
  const { canvas, add, flow, wire } = setup();
  const [no, yes, choice, after] = [add('Alert'), add('Alert'), add('If'), add('Alert')];
  const [b, a, sum] = [add('SourceNumber'), add('SourceNumber'), add('Operation')];
  flow(choice, 1, no);
  flow(choice, 0, yes);
  flow(yes, 0, after);
  wire(sum, choice);
  wire(b, sum, 1);
  wire(a, sum, 0);
  canvas.arrange();
  expect([yes.y, after.y]).toEqual([choice.y, choice.y]);
  expect(no.y).toBeGreaterThan(yes.y);
  expect(no.x).toBe(yes.x);
  expect(b.y).toBeGreaterThan(a.y);
  expect([a, sum, choice, yes, after].map(({ x }) => x)).toEqual([a, sum, choice, yes, after].map(({ x }) => x).sort((a, b) => a - b));
  expectNoOverlap(canvas);
});

test('a flow that goes back to an earlier step still goes from left to right', () => {
  const { canvas, add, flow } = setup();
  const [first, choice, again] = [add('start'), add('If'), add('Alert')];
  flow(first, 0, choice);
  flow(choice, 0, again);
  // one wire fits in a flow input, so the way back is made by hand
  again.getPort('flow_out', 0).connections.push({ nodeId: choice._id, id: 0 });
  canvas.arrange();
  expect(first.x < choice.x && choice.x < again.x).toBe(true);
  expectNoOverlap(canvas);
});

test('flows go below each other and nodes without wires in a row at the end', () => {
  const { canvas, add, flow } = setup();
  const loose = [add('SourceString'), add('SourceNumber')];
  const nodes = [add('start', 0, 10), add('Alert', 0, 20), add('Alert', 0, 30), add('Alert', 0, 40)];
  flow(nodes[0], 0, nodes[1]);
  flow(nodes[2], 0, nodes[3]);
  canvas.arrange();
  expect(nodes[2].y).toBeGreaterThan(nodes[0].y);
  expect(loose[0].y).toBeGreaterThan(nodes[2].y);
  expect(loose[1].y).toBe(loose[0].y);
  expectNoOverlap(canvas);
});

test('only moves the given nodes, as one step to undo', () => {
  jest.useFakeTimers();
  const { canvas, add, flow } = setup();
  const [first, last, other] = [add('start', 5, 5), add('Alert', 0, 300), add('Alert', 40, 40)];
  flow(first, 0, last);
  canvas.history = new History(canvas);
  jest.runOnlyPendingTimers();
  canvas.arrange([first, last]);
  jest.runOnlyPendingTimers();
  expect(other).toMatchObject({ x: 40, y: 40 });
  expect(last.y).toBe(first.y);
  canvas.history.undo();
  expect(canvas.getNode(last._id)).toMatchObject({ x: 0, y: 300 });
  expect(canvas.history.canUndo).toBe(false);
  jest.useRealTimers();
});

test('an empty canvas and nodes that were never drawn are fine', () => {
  const { canvas } = setup();
  canvas.arrange();
  ['start', 'Alert'].forEach(name => canvas.addNode(canvas.createNode(name, { x: 1, y: 1 })));
  canvas.arrange();
  canvas.nodes.forEach(({ x, y }) => expect(Number.isFinite(x + y)).toBe(true));
});
