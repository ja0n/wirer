import React from 'react';
import NodeModel from '../../Node';
import Node from './Node';
import Pill from './Pill';
import NodeContainer from './NodeContainer';
import type { Zoom, Offset } from '../../types';

type Props = {
  nodes: NodeModel[];
  offset: Offset;
  zoom: Zoom;
  renderNode: () => JSX.Element;
}

export const NodeList = ({ renderNode, ...props }: Props) => {
  const { nodes, offset, zoom } = props;
  console.debug(`NodeList - customNode: ${renderNode != null}`)
  const getComponent = (node: NodeModel) => renderNode || (node.cfg.pill ? Pill : Node);

  return (
    <React.Fragment>
      {nodes.map(node => {
        const NodeComponent: React.ElementType = getComponent(node);
        return (
          <NodeContainer key={node.key} node={node} offset={offset} zoom={zoom}>
            <NodeComponent {...deriveProps(node)} />
          </NodeContainer>
        );
      })}
    </React.Fragment>
  );
};

NodeList.defaultProps = {
  zoom: 1,
  offset: { x: 0, y: 0 },
}

const deriveProps = (node: NodeModel) => ({
  wrapper: node,
  gui: node.gui,
  inputs: node.inputs,
  // values: node.values,
  onChange: (...args) => node.onChange.call(node, ...args),
  title: node.cfg.title,
  width: node.cfg.width,
  bgColor: node.cfg.fill,
});

export default NodeList;
