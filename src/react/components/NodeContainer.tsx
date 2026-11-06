import React from 'react';
import { get } from 'lodash';
import SVGContainer from './SVGContainer';
import NodeModel from '../../Node';
import { _p } from '../../utils/points';
import type { Zoom, Offset } from '../../types';
import { WirerContext } from './Container';

const reduceMax = (key) => (max, obj) => {
  const currentValue = get(obj, key);
  return currentValue > max ? currentValue : max;
}

type Props = {
  node: NodeModel;
  zoom: Zoom;
  offset: Offset;
  width?: number;
  height?: number;
}

class NodeContainer extends React.Component<Props> {
  ref?: SVGForeignObjectElement;
  static contextType = WirerContext;

  componentDidUpdate () {
    this.updateDimensions();
  }

  updateDimensions () {
    if (!this.ref)
      return null;

    const { node, zoom } = this.props;
    const previousWidth = node.cfg.width;
    const childList = Array.from(this.ref.childNodes);
    node.cfg.width = childList.reduce(reduceMax('offsetWidth'), 0);
    node.cfg.height = childList.reduce(reduceMax('offsetHeight'), 0);
    this.ref.style.width = node.cfg.width.toString();
    this.ref.style.height = node.cfg.height.toString();
    this.ref.style.transform = `scale(${zoom})`;
    this.ref.setAttribute('width', node.cfg.width.toString());
    this.ref.setAttribute('height', node.cfg.height.toString());

    // the ports on the right moved, so their wires have to follow
    if (node.cfg.width !== previousWidth) this.context?.render.throttleUpdate();
  }

  render () {
    const { node, width, height, zoom, offset } = this.props;
    const { x, y } = _p.multiply(_p.add(node, offset), zoom);
    const style = {
      ...this.context?.render.themeStyles.nodeWrapper,
      transform: `scale(${zoom})`,
      width: Math.max(node.cfg.width || width, 60),
      height: Math.max(node.cfg.height || height, 60),
    }

    return (
      <SVGContainer
        wrapper={node}
        gui={node.gui}
        inputs={node.inputs}
        ports={node._ports}
        selected={this.context?.render.selection.includes(node)}
        x={x}
        y={y}
        offset={offset}
        zoom={zoom}
        onComponentUpdate={() => this.updateDimensions()}
      >
        <foreignObject
          ref={ref => this.ref = ref}
          className="wirer-node-html"
          style={style}
          width={width}
          height={height}
        >
          {this.props.children}
        </foreignObject>
      </SVGContainer>
    );
  }
}

export default NodeContainer;
