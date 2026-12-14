import React from 'react';
import Wirer from '../src/Wirer';
import { NodeContainer } from '../src/react/components';
import { mount } from './mount';

// TODO: Add tests related to WirerContext

describe('NodeContainer Component', () => {
  test.each([
    ['neither', 1, 0, 100],
    ['an offset', 1, 100, 200],
    // (position + offset) * zoom
    ['an offset and zoom', 2, 100, 400],
  ])('its position with %s', (name, zoom, offset, expected) => {
    const node = new Wirer().createNode('start', { x: 100, y: 100 });
    const wrapper = mount(<NodeContainer node={node} zoom={zoom} offset={{ x: offset, y: offset }} />);
    const [html] = wrapper.find('.wirer-node-html');
    expect(['x', 'y'].map(name => html.parentElement.getAttribute(name))).toEqual([`${expected}`, `${expected}`]);
    expect(html.style.transform).toBe(`scale(${zoom})`);
    wrapper.unmount();
  });
});
