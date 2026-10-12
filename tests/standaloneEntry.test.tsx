import WirerStandalone from '../src/standaloneEntry';

describe('WirerStandalone', () => {
  test('mounts on the element and re-renders when nodes are added', () => {
    document.body.innerHTML = '<div id="test"></div>';
    const element = document.getElementById('test');

    const canvas = WirerStandalone('test', { width: 300, height: 200 });
    expect(element.querySelector('svg').getAttribute('width')).toBe('300');
    expect(element.querySelectorAll('foreignObject')).toHaveLength(1); // start node

    canvas.addNode(canvas.createNode('Alert', { x: 10, y: 10 }));
    expect(element.querySelectorAll('foreignObject')).toHaveLength(2);
  });

  test('dropdowns follow the node inputs', async () => {
    document.body.innerHTML = '<div id="test"></div>';
    const canvas = WirerStandalone('test');
    canvas.clearCanvas(false);
    const source = canvas.createNode('contextValue');
    const call = canvas.createNode('call');
    const operation = canvas.createNode('Operation', { inputs: { op: '+' } });
    canvas.addNodes([source, call, operation]);
    canvas.render.sealOrDiscard(source.getPort('out', 0), call.getPort('in', 0));

    const [, method, op] = Array.from(document.querySelectorAll('select'));
    expect(method.value).toBe(call.gui.member.options[0]);

    const pick = async (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 20)); // updates are throttled
    };
    await pick(method, 'closePath()');
    await pick(op, '*');

    expect([method.value, call.inputs.member]).toEqual(['closePath()', 'closePath()']);
    expect([op.value, operation.inputs.op]).toEqual(['*', '*']);
  });

  test('text inputs keep what was typed', () => {
    document.body.innerHTML = '<div id="test"></div>';
    const canvas = WirerStandalone('test');
    const source = canvas.createNode('SourceString');
    canvas.addNode(source);

    const input = document.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'C4');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(source.inputs.text).toBe('C4');
  });

  test('loading another flow replaces the text of nodes with the same id', () => {
    document.body.innerHTML = '<div id="test"></div>';
    const canvas = WirerStandalone('test');
    const flow = (text: string) => [{
      refNode: 'SourceString', id: '1', x: 0, y: 0, inputs: { text }, ports: { out: [[]], flow_out: [] },
    }];
    canvas.loadJSON(flow('C4'));
    canvas.loadJSON(flow('4n'));
    expect(document.querySelector('input').value).toBe('4n');
  });

  test('styles can be overridden from the host', () => {
    document.body.innerHTML = '<div id="test"></div>';
    const canvas = WirerStandalone('test', { className: 'mine' });
    canvas.render.themeStyles = { nodeContainer: { borderRadius: 3 } };
    const node = canvas.createNode('Alert', { fill: 'teal' });
    node.getPort('in', 0).color = 'pink';
    canvas.addNode(node);

    const article = node._el.querySelector<HTMLElement>('.wirer-node');
    expect(document.querySelector('.wirer').className).toBe('wirer mine');
    expect(article.style.borderRadius).toBe('3px');
    expect(article.style.getPropertyValue('--wirer-node-color')).toBe('teal');
    expect(node._el.querySelector<SVGElement>('.wirer-port-data').style.getPropertyValue('--wirer-port-color')).toBe('pink');
  });
});
