import React from 'react';
import { mount, ReactWrapper } from 'enzyme';
import { act } from 'react-dom/test-utils';
import Wirer from '../src/Wirer';
import { Editor } from '../src/react/components';
import { ENTRY, RETURN } from '../src/functions';

let wrapper: ReactWrapper;
let canvas: Wirer;
let onLoad: jest.Mock;

beforeEach(() => {
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  onLoad = jest.fn(ref => { canvas = ref; });
  wrapper = mount(<Editor width={800} height={600} onLoad={onLoad} />, { attachTo: document.body.appendChild(document.createElement('div')) });
  wrapper.update();
});
afterEach(() => wrapper.unmount());

const button = (name: string, within = '') => wrapper.update().find(`${within} button`.trim())
  .filterWhere(item => item.text() === name || item.prop('aria-label') === name).first();
const click = (name: string, within?: string) => {
  const target = button(name, within);
  act(() => { target.simulate('click'); });
};
const change = (label: string, value: string) => {
  const field = () => wrapper.update().findWhere(item => ['input', 'select'].includes(item.type() as string) && item.prop('aria-label') === label).first();
  const target = field();
  act(() => { target.simulate('change', { target: { value } }); });
  const changed = field();
  if (changed.is('input')) act(() => { changed.simulate('blur'); });
};
const tab = () => wrapper.update().find('.wirer-tab');
const titles = () => wrapper.update().find('.wirer-node-title').map(item => item.text());
const settle = () => act(() => new Promise<void>(resolve => { setTimeout(resolve, 80); }));

function addStrum () {
  let id: string;
  act(() => {
    id = canvas.addFunction({ name: 'strum', inputs: [{ name: 'chord' }] }).id;
    canvas.add({ refNode: 'callFunction', inputs: { function: id } }, { x: 300, y: 50 });
  });
  return id;
}

test('opening a function shows its halves, and the tab leads back', () => {
  addStrum();
  expect(tab()).toHaveLength(0);
  click('Open strum', '.wirer-node');
  expect(tab().text()).toBe('Main flowstrum');
  expect(titles()).toEqual(['strum', 'return']);
  expect(wrapper.find('.wirer-node.is-entry .wirer-node-delete')).toHaveLength(0);
  click('Main flow');
  expect(tab()).toHaveLength(0);
  expect(titles()).toEqual(['Start', 'strum']);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a double click on its node opens it', () => {
  addStrum();
  const title = wrapper.update().find('.wirer-node-title').at(1).getDOMNode();
  act(() => { title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  expect(tab().text()).toContain('strum');
});

test('a new function opens with its name ready to type', () => {
  const [item] = canvas.listAddable();
  expect([item.group, item.label]).toEqual(['Functions', 'New function']);
  act(() => { canvas.add(item, { x: 300, y: 50 }); });
  expect(document.activeElement.getAttribute('aria-label')).toBe('Name of the function');
  change('Name of the function', 'strum');
  expect(tab().text()).toBe('Main flowstrum');
  click('Main flow');
  expect(titles()).toEqual(['Start', 'strum']);
});

test('inputs, outputs and the kind are edited in the panel', () => {
  const id = addStrum();
  act(() => canvas.open(id));
  click('Add input');
  change('Name of input', 'notes');
  change('Type of notes', 'list');
  click('Add output');
  expect(canvas.getFunction(id).inputs).toMatchObject([{ name: 'notes', types: ['list'] }, { name: 'input', types: ['unknown'] }]);
  expect(canvas.nodes[1].getPorts('in').map(({ label }) => label)).toEqual(['notes', 'input']);
  expect(canvas.nodes[1].getPorts('out').map(({ label }) => label)).toEqual(['output']);
  click('Delete notes');
  const checkbox = wrapper.update().find('input[type="checkbox"]').first();
  act(() => { checkbox.simulate('change', { target: { checked: false } }); });
  expect(canvas.nodes[1].getPorts('in').map(({ label }) => label)).toEqual(['input']);
  expect(canvas.nodes[1].getPorts('flow_in')).toHaveLength(0);
});

test('deleting a used function asks first', () => {
  addStrum();
  const list = '.wirer-variables';
  click('Delete strum', list);
  expect(wrapper.update().find('[role="alert"]').text()).toContain('strum is used in 1 place.');
  click('Keep', list);
  expect(canvas.functions).toHaveLength(1);
  click('Delete strum', list);
  click('Delete', '[role="alert"]');
  expect(canvas.functions).toHaveLength(0);
  expect(canvas.nodes[1].problem).toContain('no longer exists');
});

test('variables are listed where they belong', () => {
  const id = addStrum();
  act(() => { canvas.addVariable({ name: 'tempo' }); canvas.open(id); });
  act(() => { canvas.getFunction(id).canvas.addVariable({ name: 'step' }); });
  const sections = wrapper.update().find('.wirer-variables section').filterWhere(section => section.find('h3').exists())
    .map(section => [section.find('h3').text(), section.find('.wirer-variable').map(item => item.find('input').first().prop('value'))]);
  expect(sections).toEqual(expect.arrayContaining([['Variables in strum', ['step']], ['Shared variables', ['tempo']]]));
});

test('a function offers return, and never Start', () => {
  const id = addStrum();
  const { canvas: inside } = canvas.getFunction(id);
  const labels = (list: Wirer) => list.listAddable().map(({ refNode }) => refNode);
  expect(labels(inside)).toContain(RETURN);
  expect(labels(inside)).not.toContain('start');
  expect(labels(canvas)).not.toContain(RETURN);
  expect([...labels(canvas), ...labels(inside)]).not.toContain(ENTRY);
  canvas.updateFunction(id, { isStep: false });
  expect(labels(inside)).not.toContain(RETURN);
});

test('problems name their function and lead to it', async () => {
  const id = addStrum();
  act(() => {
    canvas.updateFunction(id, { outputs: [{ name: 'last' }] });
    canvas.nodes[1].setArg(canvas.getFunction(id).inputs[0].id, 1);
    canvas.render.sealOrDiscard(canvas.nodes[0].getPort('flow_out', 0), canvas.nodes[1].getPort('flow_in', 0));
  });
  await settle();
  click('1 problem');
  const entry = wrapper.update().find('.wirer-problems li button');
  expect(entry.text()).toBe('return in strumNeeds a value for last.');
  act(() => { entry.simulate('click'); });
  expect(tab().text()).toContain('strum');
  expect(wrapper.find('.wirer-problems li')).toHaveLength(0);
  expect(canvas.shown.render.selection.map(({ _refNode }) => _refNode)).toEqual([RETURN]);
});

test('undo opens the function it changed', async () => {
  await settle();
  const id = addStrum();
  await settle();
  const inside = canvas.getFunction(id).canvas;
  act(() => { canvas.open(id); inside.add({ refNode: 'delay', inputs: {} }, { x: 200, y: 200 }); });
  await settle();
  act(() => canvas.open());
  act(() => canvas.history.undo());
  expect(tab().text()).toContain('strum');
  expect(inside.nodes).toHaveLength(2);
  act(() => canvas.history.undo());
  expect(tab()).toHaveLength(0);
});

test('a function that goes away while it is open leads to the main flow', () => {
  const id = addStrum();
  act(() => canvas.open(id));
  act(() => canvas.loadJSON({ fluxgram: [], variables: [] }));
  expect(tab()).toHaveLength(0);
  expect(canvas.shown).toBe(canvas);
});

test('functions of a flow loaded right away can be opened', () => {
  addStrum();
  const flow = JSON.parse(JSON.stringify(canvas.toJSON()));
  wrapper.unmount();
  wrapper = mount(<Editor width={800} height={600} onLoad={ref => { canvas = ref; ref.loadJSON(flow); }} />);
  click('Open strum', '.wirer-node');
  expect(tab().text()).toContain('strum');
});

test('Run gives the flow what onRun returns', async () => {
  wrapper.unmount();
  const ctx = {};
  const onRun = jest.fn(() => ({ ctx }));
  wrapper = mount(<Editor width={800} height={600} onLoad={onLoad} onRun={onRun} />);
  wrapper.update();
  const run = jest.spyOn(canvas, 'run').mockResolvedValue({ context: {} });
  wrapper.find('button.is-primary').simulate('click');
  expect(onRun).toHaveBeenCalledWith(canvas);
  expect(run).toHaveBeenCalledWith({ ctx });
});
