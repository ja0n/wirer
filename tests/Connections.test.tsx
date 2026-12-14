import React from 'react';
import Wirer from '../src/Wirer';
import { Container } from '../src/react/components';
import { act, mount } from './mount';

describe('Connections Component', () => {
  test('it is respecting wire managing', () => {
    let wrapper;
    let canvas: Wirer;

    // no offset and no zoom
    wrapper = mount(
      <Container
        onLoad={ref => {
          canvas = ref;
        }}
      />
    );

    expect(wrapper.find('.wirer-wire')).toHaveLength(0);

    const source = canvas.createNode('SourceString', { x: 10, y: 10 });
    const alert1 = canvas.createNode('Alert', { x: 100, y: 100 });
    const alert2 = canvas.createNode('Alert', { x: 200, y: 100 });
    act(() => canvas.addNodes([source, alert1, alert2])); // add three nodes
    // add wire
    let sealed = act(() => canvas.render.sealOrDiscard(source._ports.out[0], alert1._ports.in[0]));
    expect(sealed).toBeTruthy();
    expect(wrapper.find('.wirer-wire')).toHaveLength(1);

    // add another wire
    sealed = act(() => canvas.render.sealOrDiscard(alert1._ports.flow_out[0], alert2._ports.flow_in[0]));
    expect(sealed).toBeTruthy();
    expect(wrapper.find('.wirer-wire')).toHaveLength(2);

    // try invalid wire seal
    sealed = act(() => canvas.render.sealOrDiscard(alert1._ports.flow_out[0], alert2._ports.in[0]));
    expect(sealed).toBeFalsy();
    expect(wrapper.find('.wirer-wire')).toHaveLength(2);
    wrapper.unmount();
  });
});
