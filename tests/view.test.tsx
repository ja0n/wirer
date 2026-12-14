import React from 'react';
import Wirer from '../src/Wirer';
import { Container, Editor } from '../src/react/components';
import { act, mount } from './mount';

const mountCanvas = (props = {}) => {
  let canvas: Wirer;
  const wrapper = mount(<Container {...props} onLoad={ref => { canvas = ref; }} />);
  if (!('canvas' in props)) act(() => canvas.clearCanvas(false));
  return { canvas, wrapper };
};

const addNode = (canvas: Wirer, name: string, x: number, y: number) => {
  const node = canvas.createNode(name, { x, y });
  act(() => canvas.addNodes([node]));
  return node;
};

test('unmounting removes every listener', () => {
  const active: [string, unknown][] = [];
  const spies = [
    jest.spyOn(document, 'addEventListener').mockImplementation((...args) => { active.push([args[0], args[1]]); }),
    jest.spyOn(document, 'removeEventListener').mockImplementation((...args) => {
      const index = active.findIndex(([type, listener]) => type === args[0] && listener === args[1]);
      if (index >= 0) active.splice(index, 1);
    }),
  ];
  const { canvas, wrapper } = mountCanvas();
  const own = () => active.map(([type]) => type).filter(type => ['keydown', 'copy', 'cut', 'paste'].includes(type)).length;
  const mounted = own();
  wrapper.unmount();
  spies.forEach(spy => spy.mockRestore());
  expect(mounted - own()).toBe(4);
  expect(canvas.render.react).toBeNull();
});

test('a canvas can be shown again with its nodes and view', () => {
  const first = mountCanvas();
  addNode(first.canvas, 'Alert', 10, 10);
  act(() => first.canvas.render.setZoom(2));
  const { history } = first.canvas;
  first.wrapper.unmount();

  const second = mountCanvas({ canvas: first.canvas });
  expect(second.canvas).toBe(first.canvas);
  expect(second.canvas.render.zoom).toBe(2);
  expect(second.canvas.history).toBe(history);
  expect(second.wrapper.find('.wirer-node-html')).toHaveLength(1);
  second.wrapper.unmount();
});

test('the wheel keeps the point under the mouse in place', () => {
  const { canvas, wrapper } = mountCanvas();
  const { render } = canvas;
  render.offset = { x: 30, y: -20 };
  const mouse = { x: 200, y: 120 };
  const before = render.toCanvas(mouse);
  const event = new WheelEvent('wheel', { deltaY: -1, clientX: mouse.x, clientY: mouse.y, cancelable: true });
  act(() => render._svg.dispatchEvent(event));
  expect(render.zoom).toBeCloseTo(1.05);
  expect(render.toCanvas(mouse).x).toBeCloseTo(before.x);
  expect(render.toCanvas(mouse).y).toBeCloseTo(before.y);
  expect(event.defaultPrevented).toBe(true);
  wrapper.unmount();
});

test('fit shows every node', () => {
  const { canvas, wrapper } = mountCanvas();
  const nodes = [addNode(canvas, 'Alert', -900, -400), addNode(canvas, 'Alert', 1500, 900)];
  act(() => canvas.render.fit());
  const { zoom, offset } = canvas.render;
  nodes.forEach(({ x, y, cfg }) => {
    expect((x + offset.x) * zoom).toBeGreaterThanOrEqual(0);
    expect((y + offset.y) * zoom).toBeGreaterThanOrEqual(0);
    expect((x + cfg.width + offset.x) * zoom).toBeLessThanOrEqual(800);
    expect((y + cfg.height + offset.y) * zoom).toBeLessThanOrEqual(600);
  });
  wrapper.unmount();
});

test('a clicked node is drawn on top without changing the saved order', () => {
  const { canvas, wrapper } = mountCanvas();
  const [first, second] = [addNode(canvas, 'Alert', 0, 0), addNode(canvas, 'Alert', 10, 10)];
  act(() => canvas.render.bringToFront(first));
  expect(canvas.render.getStack().map(({ _id }) => _id)).toEqual([second._id, first._id]);
  expect(canvas.nodes.map(({ _id }) => _id)).toEqual([first._id, second._id]);
  wrapper.unmount();
});

test('the editor offers stop only during a run', async () => {
  let canvas: Wirer;
  const wrapper = mount(<Editor width={800} height={600} onLoad={ref => { canvas = ref; ref.clearCanvas(); }} />);
  const button = (text: string) => wrapper.find<HTMLButtonElement>('button').find(({ textContent }) => textContent === text);
  expect(button('Stop').disabled).toBe(true);

  const start = canvas.nodes[0];
  const delay = addNode(canvas, 'delay', 200, 0);
  act(() => canvas.render.sealOrDiscard(start.getPort('flow_out', 0), delay.getPort('flow_in', 0)));
  const run = act(() => canvas.run());
  expect(button('Stop').disabled).toBe(false);
  act(() => canvas.reset());
  expect(button('Stop').disabled).toBe(true);
  await Promise.race([run, new Promise(resolve => setTimeout(resolve, 50))]);
  wrapper.unmount();
});

test('the hint and the selection bar follow the nodes', () => {
  let canvas: Wirer;
  const wrapper = mount(<Editor width={800} height={600} onLoad={ref => { canvas = ref; ref.clearCanvas(); }} />);
  expect(wrapper.find('.wirer-hint')).toHaveLength(1);
  addNode(canvas, 'Alert', 0, 0);
  act(() => canvas.notify('flow'));
  expect(wrapper.find('.wirer-hint')).toHaveLength(0);
  expect(wrapper.find('.wirer-selection')).toHaveLength(0);
  act(() => canvas.render.select([...canvas.nodes]));
  expect(wrapper.find('.wirer-selection')[0].textContent).toContain('2 selected');
  wrapper.unmount();
});
