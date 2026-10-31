/** Nodes are saved by name, the code they run comes from where they are registered. */
export const toJSON = (nodes, variables = []) => {
  const fluxgram = nodes.map(node => {
    let object = {
      refNode: node._refNode,
      inputs: node.inputs,
      id: node._id,
      x: node.x,
      y: node.y,
      ports: {} // flow_in, flow_out, in, out
    };

    for (let type in node._ports) {
      object.ports[type] = node._ports[type].map(port => [...port.connections]);
    }

    return object;
  });

  return JSON.parse(JSON.stringify({ fluxgram, variables }));
}
