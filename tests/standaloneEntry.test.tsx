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
    const getInstance = canvas.createNode('getInstance');
    const actInstance = canvas.createNode('actInstance');
    const operation = canvas.createNode('Operation', { inputs: { op: '+' } });
    canvas.addNodes([getInstance, actInstance, operation]);
    canvas.render.sealOrDiscard(getInstance.getPort('out', 0), actInstance.getPort('in', 0));

    const [, method, op] = Array.from(document.querySelectorAll('select'));
    expect(method.value).toBe(actInstance.gui.method.options[0]);

    const pick = async (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 20)); // updates are throttled
    };
    await pick(method, 'globalAlpha');
    await pick(op, '*');

    expect([method.value, actInstance.inputs.method]).toEqual(['globalAlpha', 'globalAlpha']);
    expect([op.value, operation.inputs.op]).toEqual(['*', '*']);
  });
});
