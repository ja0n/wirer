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

function clipboard (type: string, data: Record<string, string>, target: Element = document.body) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    clipboardData: { setData: (type, text) => { data[type] = text; }, getData: type => data[type] ?? '' },
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

const list = (canvas: Wirer) => canvas.nodes.map(({ _refNode, x, y }) => [_refNode, x, y]);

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

  test('copies keep the wires between them and go where the mouse is', () => {
    const setup = mountCanvas();
    ({ wrapper } = setup);
    const { canvas, add, wire, svg } = setup;
    const [number, sum, outside] = [add('SourceNumber', 200, 100, { number: 3 }), add('Operation', 400, 150, { op: '+' }), add('SourceNumber', 0, 300)];
    wire(number, sum);
    wire(outside, sum, 1);
    const data = {};
    mouse(svg, 'mousedown', 5, 5);
    mouse(svg, 'mouseup', 5, 5);
    expect(clipboard('copy', data)).toBe(false);

    canvas.render.select([number, sum]);
    expect(clipboard('copy', data)).toBe(true);
    mouse(svg, 'mousemove', 50, 500);
    clipboard('paste', data);
    const [numberCopy, sumCopy] = canvas.render.selection;
    expect(list(canvas).slice(-2)).toEqual([['SourceNumber', 50, 500], ['Operation', 250, 550]]);
    expect(numberCopy.inputs).toEqual({ number: 3 });
    expect(sumCopy.getPort('in', 0).connections).toEqual([{ nodeId: numberCopy._id, id: 0 }]);
    expect(sumCopy.getPort('in', 1).connections).toEqual([]);
    expect(number.getPort('out', 0).connections).toEqual([{ nodeId: sum._id, id: 0 }]);

    clipboard('paste', data);
    expect(list(canvas).slice(-2)).toEqual([['SourceNumber', 80, 530], ['Operation', 280, 580]]);

    const count = canvas.nodes.length;
    expect(clipboard('paste', { 'text/plain': 'just text' })).toBe(false);
    clipboard('paste', { 'text/plain': '{"fluxgram": 1' });
    clipboard('paste', { 'text/plain': '{"fluxgram":[{"refNode":"SourceNumber","id":"1","x":0,"y":0,"ports":{}},{"refNode":"gone","id":"2"}]}' });
    const input = document.body.appendChild(document.createElement('input'));
    expect(clipboard('paste', data, input)).toBe(false);
    expect(canvas.nodes).toHaveLength(count);

    canvas.render.select([outside]);
    clipboard('cut', data);
    expect(canvas.nodes).toHaveLength(count - 1);
  });

  test('duplicates share variables, but a named output gets its own', () => {
    const setup = mountCanvas();
    ({ wrapper } = setup);
    const { canvas, add } = setup;
    const tempo = canvas.addVariable({ name: 'tempo', value: 120 });
    const number = add('SourceNumber', 200, 100);
    const note = canvas.nameOutput(number.getPort('out', 0), 'note');
    const pills = [add('getVariable', 0, 300, { variable: tempo.id }), add('getVariable', 0, 400, { variable: note.id })];

    const [alone] = canvas.pasteNodes(canvas.copyNodes([pills[1]]));
    expect(alone.inputs.variable).toBe(note.id);

    const [numberCopy, tempoCopy, noteCopy] = canvas.pasteNodes(canvas.copyNodes([number, ...pills]));
    expect(tempoCopy.inputs.variable).toBe(tempo.id);
    expect(canvas.getVariable(noteCopy.inputs.variable)).toMatchObject({ name: 'note 2', source: { nodeId: numberCopy._id, port: 0 } });
    expect(canvas.listProblems()).toEqual([]);

    const other = new Wirer();
    const copy = canvas.copyNodes([canvas.nodes[0], pills[0]]);
    [1, 2].forEach(() => other.pasteNodes(copy));
    expect(other.variables).toEqual([tempo]);
    expect(other.nodes.map(({ _refNode }) => _refNode)).toEqual(['start', 'getVariable', 'getVariable']);
  });
});
