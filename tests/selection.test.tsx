import React from 'react';
import { mount } from 'enzyme';
import Wirer from '../src/Wirer';
import { Container } from '../src/react/components';

function mountCanvas () {
  let canvas: Wirer;
  const parent = document.body.appendChild(document.createElement('div'));
  const wrapper = mount(<Container onLoad={ref => { canvas = ref; }} />, { attachTo: parent });
  const add = (name, x, y, inputs = {}) => {
    const node = canvas.createNode(name, { x, y, inputs });
    canvas.addNode(node);
    return node;
  };
  const wire = (from, to, input = 0) =>
    expect(canvas.render.sealOrDiscard(from.getPort('out', 0), to.getPort('in', input))).toBeTruthy();
  return { canvas, add, wire, wrapper, svg: canvas.render._svg };
}

const mouse = (target: EventTarget, type: string, x: number, y: number, init = {}) =>
  target.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, ...init }));

const getTitle = node => node._el.querySelector('.wirer-node-title');
const getIds = nodes => nodes.map(({ _id }) => _id);

const press = (key: string, init = {}) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));

describe('selection', () => {
  beforeAll(() => { ['debug', 'warn'].forEach((name: any) => jest.spyOn(console, name).mockImplementation(() => {})); });
  // jsdom has no layout
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 100 });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 50 });
  });
  let wrapper;
  afterEach(() => wrapper.unmount());

  test('clicks and areas select nodes, which move and are deleted together', () => {
    const setup = mountCanvas();
    ({ wrapper } = setup);
    const { canvas, add, svg } = setup;
    const [start] = canvas.nodes;
    const [first, second, third] = [add('Alert', 200, 100), add('Alert', 200, 200), add('Alert', 500, 400)];
    canvas.render.forceUpdate();
    const { render } = canvas;

    mouse(getTitle(first), 'mousedown', 210, 110);
    mouse(getTitle(first), 'mouseup', 210, 110);
    expect(getIds(render.selection)).toEqual(getIds([first]));
    mouse(getTitle(second), 'mousedown', 210, 210, { shiftKey: true });
    mouse(getTitle(second), 'mouseup', 210, 210, { shiftKey: true });
    expect(getIds(render.selection)).toEqual(getIds([first, second]));

    mouse(getTitle(first), 'mousedown', 210, 110);
    mouse(svg, 'mousemove', 230, 150);
    mouse(svg, 'mouseup', 230, 150);
    expect([first, second, third].map(({ x, y }) => [x, y])).toEqual([[220, 140], [220, 240], [500, 400]]);
    expect(render.selection).toHaveLength(2);
    // without moving, a click leaves only that one
    mouse(getTitle(first), 'mousedown', 230, 150);
    mouse(getTitle(first), 'mouseup', 230, 150);
    expect(getIds(render.selection)).toEqual(getIds([first]));

    mouse(svg, 'mousedown', 450, 480, { shiftKey: true });
    mouse(window, 'mousemove', 310, 230);
    expect(render.marquee).toBeTruthy();
    expect(getIds(render.selection)).toEqual(getIds([first, second]));
    mouse(window, 'mousemove', 510, 230);
    mouse(window, 'mouseup', 510, 230);
    expect(render.marquee).toBeNull();
    expect(getIds(render.selection)).toEqual(getIds([first, third]));

    press('Delete', { code: 'Delete' });
    expect(getIds(canvas.nodes)).toEqual(getIds([start, second]));
    expect(getIds(render.selection)).toEqual(getIds([]));
  });
});
