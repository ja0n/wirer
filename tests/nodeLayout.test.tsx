import React from 'react';
import type Wirer from '../src/Wirer';
import { Editor } from '../src/react/components';
import { act, click, mount, Mounted } from './mount';

let canvas: Wirer;
let wrapper: Mounted;

beforeEach(() => {
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  wrapper = mount(<Editor onLoad={ref => { canvas = ref; }} />);
  act(() => canvas.clearCanvas(false));
});

afterEach(() => wrapper.unmount());

const add = (name: string, inputs = {}) => {
  const node = canvas.createNode(name, { inputs });
  act(() => canvas.addNode(node));
  const find = (selector: string) => wrapper.find('.wirer-node').pop().querySelectorAll(selector);
  return { node, find };
};

test('the flow goes through the header, and choices keep their rows', () => {
  const { find } = add('If');
  expect(find('header svg.wirer-port-flow')).toHaveLength(1);
  expect(find('.wirer-rows svg.wirer-port-flow')).toHaveLength(2);
});

test('a node with nothing but its flow is a single header', () => {
  const { find } = add('start');
  expect(find('header svg.wirer-port-flow')).toHaveLength(2);
  expect(find('.wirer-rows')).toHaveLength(0);
});

describe('the name of an operation', () => {
  const setup = () => {
    const { node, find } = add('Operation', { op: '*' });
    const member = () => find('.wirer-member')[0];
    return { node, member, press: () => act(() => member().querySelector('select').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))) };
  };
  const options = () => wrapper.find('.wirer-quick-add [role="option"]');

  test('opens a list that starts with the current choice', () => {
    const { member, press } = setup();
    press();
    expect(options()[0].textContent).toBe('*current');
    expect(options().filter(option => option.textContent.includes('current'))).toHaveLength(1);
    expect(member().classList.contains('is-open')).toBe(true);
  });

  test('closes the list with a second click', () => {
    const { member, press } = setup();
    press();
    press();
    expect(options()).toHaveLength(0);
    expect(member().classList.contains('is-open')).toBe(false);
  });

  test('changes with a pick', () => {
    const { node, member, press } = setup();
    press();
    click(options()[1]);
    expect(node.inputs.op).not.toBe('*');
    expect(member().classList.contains('is-open')).toBe(false);
  });

  test('stays the same when the current choice is picked', () => {
    const { node, press } = setup();
    const onChange = jest.spyOn(node, 'onChange');
    press();
    click(options()[0]);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('naming a node', () => {
  const getTitle = node => node._el.querySelector('.wirer-node-title');
  const startNaming = node => act(() => { getTitle(node).dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  const finish = (node, name: string, key: string) => act(() => {
    const field = node._el.querySelector('.wirer-node-name');
    field.value = name;
    field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

  test('shows the name, saves it, and an empty one brings the title back', () => {
    const { node } = add('list');
    startNaming(node);
    finish(node, ' kick ', 'Enter');
    expect(getTitle(node).textContent).toBe('kick');
    expect(canvas.toJSON().fluxgram.find(({ id }) => id === node._id).inputs.nodeName).toBe('kick');

    startNaming(node);
    finish(node, '', 'Enter');
    expect(getTitle(node).textContent).toBe('List');
  });

  test('Escape keeps the old name', () => {
    const { node } = add('list');
    startNaming(node);
    finish(node, 'kick', 'Escape');
    expect(getTitle(node).textContent).toBe('List');
    expect(node.inputs.nodeName).toBeUndefined();
  });

  test('works with only the keyboard, and goes back to the title', () => {
    const { node } = add('list');
    getTitle(node).focus();
    act(() => { getTitle(node).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(document.activeElement).toBe(node._el.querySelector('.wirer-node-name'));
    finish(node, 'kick', 'Enter');
    expect(getTitle(node).textContent).toBe('kick');
    expect(document.activeElement).toBe(getTitle(node));
  });
});
