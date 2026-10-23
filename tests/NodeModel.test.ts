import Wirer from '../src/Wirer';

describe('Wirer', () => {
  test('it is respecting wire managing', () => {
    let canvas = new Wirer();

    // no offset and no zoom
    canvas.clearCanvas(false);

    expect(canvas.nodes).toHaveLength(0);

    const source = canvas.createNode('SourceString', { x: 10, y: 10 });
    const alert1 = canvas.createNode('Alert', { x: 100, y: 100 });
    const alert2 = canvas.createNode('Alert', { x: 200, y: 100 });
    canvas.addNodes([source, alert1, alert2]); // add two nodes
    // add wire
    expect(source.getPorts('in')).toHaveLength(0);
    expect(source.getPorts('out')).toHaveLength(1);
    expect(source.getPorts('flow_in')).toHaveLength(0);
    expect(source.getPorts('flow_out')).toHaveLength(0);

    expect(alert1.getPorts('in')).toHaveLength(1);
    expect(alert1.getPorts('out')).toHaveLength(0);
    expect(alert1.getPorts('flow_in')).toHaveLength(1);
    expect(alert1.getPorts('flow_out')).toHaveLength(1);

    let sealed = canvas.render.sealOrDiscard(source.getPort('out', 0), alert1.getPort('in', 0));
    expect(sealed).toBeTruthy();
    expect(canvas.render._wires).toHaveLength(1);

    // add another wire
    sealed = canvas.render.sealOrDiscard(alert1._ports.flow_out[0], alert2._ports.flow_in[0]);
    expect(sealed).toBeTruthy();
    expect(canvas.render._wires).toHaveLength(2);

    // try invalid wire seal
    sealed = canvas.render.sealOrDiscard(alert1._ports.flow_out[0], alert2._ports.in[0]);
    expect(sealed).toBeFalsy();
    expect(canvas.render._wires).toHaveLength(2);
  });

  test('library nodes keep wires and ports in sync', () => {
    let canvas = new Wirer();
    canvas.clearCanvas(false);
    expect(canvas.nodes).toHaveLength(0);

    const source = canvas.createNode('contextValue', { x: 10, y: 10 });
    const call = canvas.createNode('call', { x: 200, y: 100 });
    const number1 = canvas.createNode('SourceNumber', { x: 100, y: 100, inputs: { number: 100 } });
    const number2 = canvas.createNode('SourceNumber', { x: 100, y: 200, inputs: { number: 200 } });


    canvas.addNodes([
      source, call, number1, number2
    ]);

    // the method's ports depend on the type of the connected object
    canvas.render.sealOrDiscard(source.getPort('out', 0), call.getPort('in', 0));
    call.onChange({ id: 'member', value: 'strokeRect(x, y, w, h)' });

    expect(call._ports.in.map(port => port.label)).toEqual(['CanvasRenderingContext2D', 'x', 'y', 'w', 'h']);
    canvas.render.sealOrDiscard(number1.getPort('out', 0), call.getPort('in', 1));
    canvas.render.sealOrDiscard(number1.getPort('out', 0), call.getPort('in', 2));
    canvas.render.sealOrDiscard(number2.getPort('out', 0), call.getPort('in', 3));
    canvas.render.sealOrDiscard(number2.getPort('out', 0), call.getPort('in', 4));
    expect(canvas.render.getConnections().length).toBe(5);
    expect(call.wires.length).toBe(5);
    expect(call._ports.in[0].connections.length).toBe(1);
    expect(call._ports.in[1].connections.length).toBe(1);
    expect(call._ports.in[2].connections.length).toBe(1);
    expect(call._ports.in[3].connections.length).toBe(1);
    expect(call._ports.in[4].connections.length).toBe(1);
    expect(number1.wires.length).toBe(2);
    expect(number2.wires.length).toBe(2);
    expect(number1._ports.out[0].connections.length).toBe(2);
    expect(number2._ports.out[0].connections.length).toBe(2);

    call.onChange({ id: 'member', value: 'closePath()' });
    expect(call._ports.in).toHaveLength(1);

    // assert connections were properly removed after changing port configuration
    expect(canvas.render.getConnections().length).toBe(1);
    expect(call.wires.length).toBe(1);
    expect(call._ports.in[0].connections.length).toBe(1);
    expect(number1.wires.length).toBe(0);
    expect(number2.wires.length).toBe(0);
    expect(number1._ports.out[0].connections.length).toBe(0);
    expect(number2._ports.out[0].connections.length).toBe(0);
  })

  test('attaching an object keeps the chosen method or defaults to the first one', () => {
    const canvas = new Wirer();
    const source = canvas.createNode('contextValue');
    const unset = canvas.createNode('call');
    const chosen = canvas.createNode('call', { inputs: { member: 'strokeRect(x, y, w, h)' } });
    canvas.addNodes([source, unset, chosen]);

    canvas.render.sealOrDiscard(source.getPort('out', 0), unset.getPort('in', 0));
    canvas.render.sealOrDiscard(source.getPort('out', 0), chosen.getPort('in', 0));

    expect(unset.inputs.member).toBe(unset.gui.member.options[0]);
    expect(chosen.inputs.member).toBe('strokeRect(x, y, w, h)');
    expect(chosen.getPorts('in')).toHaveLength(5);
  });

  test('nodes added after a flow was loaded get an id of their own', () => {
    const canvas = new Wirer();
    const node = id => ({ refNode: 'SourceNumber', inputs: {}, id, x: 0, y: 0, ports: { out: [], flow_out: [] } });
    canvas.loadJSON(['1', '2', '3'].map(node));
    canvas.addNodes([canvas.createNode('SourceNumber'), canvas.createNode('SourceNumber')]);
    expect(new Set(canvas.nodes.map(({ _id }) => _id)).size).toBe(5);
  });
});
