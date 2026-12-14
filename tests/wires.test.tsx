import React from 'react';
import type Wirer from '../src/Wirer';
import { Container } from '../src/react/components';
import { describeCurve, describeWire, getMiddle } from '../src/wirePath';
import { act, mount, Mounted } from './mount';

let canvas: Wirer;
let wrapper: Mounted;

beforeEach(() => {
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  wrapper = mount(<Container onLoad={ref => { canvas = ref; }} />);
  act(() => canvas.clearCanvas(false));
});

afterEach(() => wrapper.unmount());

const add = (name: string, inputs = {}) => {
  const node = canvas.createNode(name, { inputs });
  act(() => canvas.addNode(node));
  return node;
};
const connect = (...ports: Parameters<Wirer['render']['sealOrDiscard']>) => act(() => canvas.render.sealOrDiscard(...ports));
const fire = (target: Element, type: string, options = {}) =>
  act(() => target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, ...options })));
const isOpen = port => !!port._el.parentNode.querySelector('.wirer-port-hole');

test('a port is a socket until something is plugged in', () => {
  const [source, alert] = [add('SourceString'), add('Alert')];
  const ports = [source.getPort('out', 0), alert.getPort('in', 0)];
  expect(ports.map(isOpen)).toEqual([true, true]);
  const wire = connect(...ports);
  expect(ports.map(isOpen)).toEqual([false, false]);
  act(() => canvas.render.removeWire(wire));
  act(() => canvas.render.forceUpdate());
  expect(ports.map(isOpen)).toEqual([true, true]);
});

test('a wire that is clicked shows that it is selected', () => {
  const wire = connect(add('SourceString').getPort('out', 0), add('Alert').getPort('in', 0));
  const group = () => wrapper.find('g.wirer-wire')[0];
  expect(group().classList.contains('is-selected')).toBe(false);
  fire(wire._el.querySelector('.wirer-wire-ring'), 'mousedown');
  act(() => canvas.render.forceUpdate());
  expect(group().classList.contains('is-selected')).toBe(true);
});

test('a wire being drawn snaps into the ports that accept it', () => {
  const [source, alert] = [add('SourceString'), add('Alert')];
  const [from, to, flow] = [source.getPort('out', 0), alert.getPort('in', 0), alert.getPort('flow_in', 0)];
  fire(from._el, 'mousedown');
  const getEnd = () => canvas.render.looseWire.getControlPoints()[1];
  fire(to._el, 'mousemove', { clientX: 5, clientY: 6 });
  expect(getEnd()).toBe(to);
  fire(flow._el, 'mousemove', { clientX: 5, clientY: 6 });
  expect(getEnd()).toEqual({ x: 5, y: 6 });
  fire(to._el, 'mouseup');
  expect(to.connections).toHaveLength(1);
});

describe('the curve of a wire', () => {
  const getReach = (x: number, y: number, direction?: number, zoom?: number) =>
    Number(describeCurve({ x: 0, y: 0 }, { x, y }, direction, zoom).split(' ')[4]);

  test('goes halfway when the ports face each other', () => expect(getReach(400, 100)).toBe(200));
  test('leaves the port sideways when the other one is below', () => expect(getReach(0, 300)).toBe(40));
  test('stays close to the nodes when it goes back', () => expect(getReach(-1000, 0)).toBe(160));
  test('is short between ports that are close', () => expect(getReach(10, 0)).toBe(5));
  test('turns around when drawn from an input', () => expect(getReach(-400, 0, -1)).toBe(-200));
  test('grows with the zoom', () => expect(getReach(0, 900, 1, 2)).toBe(80));
});

describe('a wire of right angles', () => {
  const grid = (x: number, y: number, options = {}) => describeWire('grid', { x: 0, y: 0 }, { x, y }, options);
  const turns = (x: number, y: number, options = {}) => [...grid(x, y, options).d.matchAll(/Q (\S+) (\S+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

  test('turns just before the node it goes to', () => expect(turns(400, 100)).toEqual([[382, 0], [382, 100]]));
  test('keeps to its own lane', () => expect(turns(400, 100, { lane: 2 })).toEqual([[366, 0], [366, 100]]));
  test('leaves the port before it turns', () => expect(turns(20, 100, { lane: 5 })).toEqual([[10, 0], [10, 100]]));
  test('goes back between the nodes', () => expect(turns(-400, 200)).toEqual([[18, 0], [18, 100], [-418, 100], [-418, 200]]));
  test('goes back above nodes side by side', () => expect(turns(-400, 0)).toEqual([[18, 0], [18, -48], [-418, -48], [-418, 0]]));
  test('is the same when drawn from the input', () => {
    expect(describeWire('grid', { x: 400, y: 100 }, { x: 0, y: 0 }, { direction: -1 })).toEqual(grid(400, 100));
  });
  test('has its arrow on the longest part', () => {
    expect(grid(400, 100).middle).toEqual({ x: 191, y: 0, angle: 0 });
    expect(grid(400, 0).middle).toEqual({ x: 200, y: 0, angle: 0 });
    expect(Math.abs(grid(-400, 200).middle.angle)).toBe(180);
    expect(grid(60, 40).middle).toBeUndefined();
  });
});

test('a straight wire goes directly, with its arrow along it', () => {
  expect(describeWire('straight', { x: 0, y: 0 }, { x: 200, y: 200 })).toEqual({ d: 'M 0 0 L 200 200', middle: { x: 100, y: 100, angle: 45 } });
});

test('the canvas sets the path of its wires', () => {
  connect(add('SourceString').getPort('out', 0), add('Alert').getPort('in', 0));
  const getPath = () => wrapper.find('.wirer-wire-core')[0].getAttribute('d');
  expect(getPath()).toContain('C');
  wrapper.render(<Container wirePath="straight" />);
  expect(getPath()).toMatch(/^M \S+ \S+ L \S+ \S+$/);
});

test('a flow port is a socket until it is connected', () => {
  const [first, second] = [add('Alert'), add('Alert')];
  const ports = [first.getPort('flow_out', 0), second.getPort('flow_in', 0)];
  expect(ports.map(isOpen)).toEqual([true, true]);
  connect(...ports);
  expect(ports.map(isOpen)).toEqual([false, false]);
});

describe('the arrow halfway a flow wire', () => {
  const middle = (x: number, y: number, direction?: number) => getMiddle({ x: 0, y: 0 }, { x, y }, direction);

  test('points to the next step', () => expect(middle(400, 0)).toEqual({ x: 200, y: 0, angle: 0 }));
  test('points back when the next step is behind', () => expect(Math.abs(middle(-400, 0).angle)).toBe(180));
  test('points the same way when drawn from the input', () => {
    expect(middle(-400, -100, -1).angle).toBeCloseTo(middle(400, 100).angle);
  });
  test('is left out of a short wire', () => expect(middle(60, 40)).toBeUndefined());
  test('is only on flow wires', () => {
    const [source, first, second] = [add('SourceString'), add('Alert'), add('Alert')];
    [source, first, second].forEach((node, index) => Object.assign(node, { x: index * 400 }));
    connect(source.getPort('out', 0), first.getPort('in', 0));
    connect(first.getPort('flow_out', 0), second.getPort('flow_in', 0));
    expect(wrapper.find('.wirer-wire').map(wire => wire.querySelectorAll('.wirer-wire-arrow').length)).toEqual([0, 1]);
  });
});

describe('moving a wire', () => {
  const setup = () => {
    const nodes = [add('SourceString'), add('Alert'), add('Alert')];
    const [out, first, second] = [nodes[0].getPort('out', 0), nodes[1].getPort('in', 0), nodes[2].getPort('in', 0)];
    const wire = connect(out, first);
    return { nodes, out, first, second, wire };
  };
  const drag = (from, to: Element) => {
    fire(from._el, 'mousedown');
    fire(to, 'mousemove');
    fire(to, 'mouseup');
  };

  test('takes it to another port', () => {
    const { out, first, second } = setup();
    drag(first, second._el);
    expect([out, first, second].map(port => port.connections.length)).toEqual([1, 0, 1]);
    expect(canvas.render._wires).toHaveLength(1);
  });

  test('is one step to undo', () => {
    jest.useFakeTimers();
    const { nodes, first, second } = setup();
    jest.runOnlyPendingTimers();
    const before = JSON.stringify(canvas.toJSON());
    canvas.history.clear();
    jest.runOnlyPendingTimers();
    drag(first, second._el);
    jest.runOnlyPendingTimers();
    expect(JSON.stringify(canvas.toJSON())).not.toBe(before);
    act(() => canvas.history.undo());
    expect(JSON.stringify(canvas.toJSON())).toBe(before);
    expect(nodes).toHaveLength(3);
    jest.useRealTimers();
  });

  test('removes it on empty space', () => {
    const { first } = setup();
    drag(first, canvas.render._svg);
    expect(canvas.render._wires).toHaveLength(0);
    expect(first.connections).toHaveLength(0);
  });

  test('changes nothing on its own port, on a port that refuses it or outside of the canvas', () => {
    const { nodes, first, wire } = setup();
    [first._el, nodes[2].getPort('flow_in', 0)._el, document.body].forEach(target => {
      drag(first, target);
      expect(canvas.render._wires).toEqual([wire]);
      expect(canvas.render.looseWire).toBeNull();
      expect(canvas.render.getConnections()).toEqual([wire]);
    });
  });

  test('hides it until Escape puts it back', () => {
    const { first, wire } = setup();
    fire(first._el, 'mousedown');
    expect(canvas.render.getConnections()).not.toContain(wire);
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(canvas.render.getConnections()).toEqual([wire]);
    fire(canvas.render._svg, 'mouseup');
    expect(canvas.render._wires).toEqual([wire]);
  });

  test('works from the output of a step too', () => {
    const steps = [add('Alert'), add('Alert'), add('Alert')];
    connect(steps[0].getPort('flow_out', 0), steps[2].getPort('flow_in', 0));
    drag(steps[0].getPort('flow_out', 0), steps[1].getPort('flow_out', 0)._el);
    const [wire] = canvas.render._wires;
    expect(wire.getPorts()).toEqual([steps[1].getPort('flow_out', 0), steps[2].getPort('flow_in', 0)]);
  });
});

test('hovering a port marks its wires and where they go', () => {
  const [source, first, second] = [add('SourceString'), add('Alert'), add('Alert')];
  const [out, to, other] = [source.getPort('out', 0), first.getPort('in', 0), second.getPort('in', 0)];
  const wire = connect(out, to);
  const areTraced = () => [out, to, other, wire].map(({ _el }) => _el.hasAttribute('data-traced'));
  fire(out._el, 'mouseover');
  expect(areTraced()).toEqual([true, true, false, true]);
  fire(canvas.render._svg, 'mouseover');
  expect(areTraced()).toEqual([false, false, false, false]);
});

test('only the wires into a running node move', () => {
  const [source, first, second] = [add('SourceString'), add('Alert'), add('Alert')];
  const wires = [
    connect(source.getPort('out', 0), first.getPort('in', 0)),
    connect(first.getPort('flow_out', 0), second.getPort('flow_in', 0)),
  ];
  const areMoving = () => wires.map(({ _el }) => _el.hasAttribute('data-running'));
  first.startStep();
  expect(areMoving()).toEqual([true, false]);
  first.clearRun();
  expect(areMoving()).toEqual([false, false]);
});

test('a node that runs again and again stays marked until it stops', () => {
  jest.useFakeTimers();
  const node = add('Alert');
  const isRunning = () => node._el.hasAttribute('data-running');
  for (let pass = 0; pass < 5; pass++) {
    node.startStep();
    node.endStep();
    jest.advanceTimersByTime(200);
    expect(isRunning()).toBe(true);
  }
  jest.advanceTimersByTime(600);
  expect(isRunning()).toBe(false);
  jest.useRealTimers();
});

test('a wire drawn from an input starts at the output', () => {
  const [out, to] = [add('SourceString').getPort('out', 0), add('Alert').getPort('in', 0)];
  fire(to._el, 'mousedown');
  fire(out._el, 'mouseup');
  expect(canvas.render._wires[0].getPorts()).toEqual([out, to]);
});
