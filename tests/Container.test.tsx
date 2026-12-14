import React from 'react';
import Wirer from '../src/Wirer';
import { Container } from '../src/react/components';
import { act, mount } from './mount';

describe('Container Component', () => {
  test('it is respecting node managing', () => {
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

    expect(wrapper.find('.wirer-node-html')).toHaveLength(0);

		act(() => canvas.clearCanvas()); // clear and add default node
    expect(wrapper.find('.wirer-node-html')).toHaveLength(1); // initial start node

		act(() => canvas.clearCanvas(false)); // clear all nodes
    expect(wrapper.find('.wirer-node-html')).toHaveLength(0);

		const source = canvas.createNode('SourceString', { x: 10, y: 10 });
		const alert = canvas.createNode('Alert', { x: 100, y: 100 });
		act(() => canvas.addNodes([source, alert])); // add two nodes
		const sealed = act(() => canvas.render.sealOrDiscard(source._ports.out[0], alert._ports.in[0]));

    expect(sealed).toBeTruthy();
    expect(wrapper.find('.wirer-node-html')).toHaveLength(2); // two added
    wrapper.unmount()
	});

  test('grid is calculated based on zoom and offset', () => {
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
		let style;

    // IMPROVE: assert against element style
		// style = wrapper.find('.svg-content').get(0).props.style;
		style = canvas.render.getGridStyle();
    // unset, so the stylesheet decides
		expect(style.backgroundColor).toBeUndefined();
		expect(style).toHaveProperty('backgroundPositionX', '0px');
		expect(style).toHaveProperty('backgroundPositionY', '0px');
		expect(style).toHaveProperty('backgroundSize', '20px 20px');
    expect(style).toHaveProperty('backgroundImage', `linear-gradient(to right, var(--wirer-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--wirer-grid) 1px, transparent 1px)`);

		canvas.render.offset = { x: 100, y: 100 };
		canvas.render.backgroundColor = 'blue';
		canvas.render.gridColor = 'green';
		canvas.render.gridSize = 50;

		style = canvas.render.getGridStyle();
		expect(style).toHaveProperty('backgroundColor', 'blue')
		expect(style).toHaveProperty('backgroundPositionX', '100px');
		expect(style).toHaveProperty('backgroundPositionY', '100px');
		expect(style).toHaveProperty('backgroundSize', '50px 50px');
    expect(style).toHaveProperty('backgroundImage', `linear-gradient(to right, green 1px, transparent 1px), linear-gradient(to bottom, green 1px, transparent 1px)`);
		canvas.render.zoom = 2;
		style = canvas.render.getGridStyle();
		expect(style).toHaveProperty('backgroundPositionX', '200px');
		expect(style).toHaveProperty('backgroundPositionY', '200px');
		expect(style).toHaveProperty('backgroundSize', '100px 100px');
    expect(style).toHaveProperty('backgroundImage', `linear-gradient(to right, green 2px, transparent 2px), linear-gradient(to bottom, green 2px, transparent 2px)`);

    wrapper.unmount()
	});
});

// from React 18 on, it takes every new component down and brings it back
test('a canvas works in StrictMode', () => {
  let canvas: Wirer;
  const wrapper = mount(<React.StrictMode><Container onLoad={loaded => { canvas = loaded; }} /></React.StrictMode>);
  act(() => canvas.addNode(canvas.createNode('Alert')));
  expect(wrapper.find('.wirer-node-html')).toHaveLength(canvas.nodes.length);

  const pan = canvas.render.offset.x;
  const [svg] = wrapper.find('svg.wirer-canvas');
  const fire = (type: string, clientX: number) => act(() => svg.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY: 500 })));
  fire('mousedown', 500);
  fire('mousemove', 540);
  fire('mouseup', 540);
  expect(canvas.render.offset.x - pan).toBe(40);
  wrapper.unmount();
});
