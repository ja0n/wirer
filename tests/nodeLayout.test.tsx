import React from 'react';
import { mount } from 'enzyme';
import type Wirer from '../src/Wirer';
import { Editor } from '../src/react/components';

let canvas: Wirer;
let wrapper;

beforeEach(() => {
  jest.spyOn(console, 'debug').mockImplementation(() => {});
  wrapper = mount(<Editor onLoad={ref => { canvas = ref; }} />, { attachTo: document.body.appendChild(document.createElement('div')) });
  canvas.clearCanvas(false);
});

afterEach(() => wrapper.unmount());

const add = (name: string, inputs = {}) => {
  const node = canvas.createNode(name, { inputs });
  canvas.addNode(node);
  const find = (selector: string) => wrapper.update().find('.wirer-node').last().find(selector);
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
    const member = () => find('.wirer-member');
    return { node, member, press: () => member().find('select').simulate('mousedown') };
  };
  const options = () => wrapper.update().find('.wirer-quick-add [role="option"]');

  test('opens a list that starts with the current choice', () => {
    const { member, press } = setup();
    press();
    expect(options().first().text()).toBe('*current');
    expect(options().filterWhere(option => option.text().includes('current'))).toHaveLength(1);
    expect(member().hasClass('is-open')).toBe(true);
  });

  test('closes the list with a second click', () => {
    const { member, press } = setup();
    press();
    press();
    expect(options()).toHaveLength(0);
    expect(member().hasClass('is-open')).toBe(false);
  });

  test('changes with a pick', () => {
    const { node, member, press } = setup();
    press();
    options().at(1).simulate('click');
    expect(node.inputs.op).not.toBe('*');
    expect(member().hasClass('is-open')).toBe(false);
  });

  test('stays the same when the current choice is picked', () => {
    const { node, press } = setup();
    const onChange = jest.spyOn(node, 'onChange');
    press();
    options().first().simulate('click');
    expect(onChange).not.toHaveBeenCalled();
  });
});
