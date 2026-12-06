import React from 'react';
import BaseWire from '../../BaseWire';
import { Offset, Position, Zoom } from '../../types';
import Port from '../../Port';
import { classNames } from '../../utils/dom';
import { getShownType } from '../../values';
import { describeWire, WirePath } from '../../wirePath';

type Props = {
  wrapper: BaseWire;
  zoom: Zoom;
  offset: Offset;
  path?: WirePath;
  isSelected?: boolean;
  /** Still being drawn by the mouse. */
  isLoose?: boolean;
}

const getWireType = (points: (Port | Position)[]) => {
  const types = points.filter((point): point is Port => point instanceof Port).map(getShownType);
  return types.find(type => type !== 'unknown') ?? 'unknown';
};

/** The first input is the closest to the node for a wire from above, the last one for a wire from below, so they do not cross. */
function getLane (points: (Port | Position)[], from: Position, to: Position) {
  const input = points.find((point): point is Port => point instanceof Port && point.direction === 'in');
  if (!input) return 0;
  const { flow_in, in: data } = input.node._ports;
  const inputs = [...flow_in, ...data];
  const isFromAbove = (input === points[1] ? to.y - from.y : from.y - to.y) > 0;
  return Math.max(isFromAbove ? inputs.indexOf(input) : inputs.length - 1 - inputs.indexOf(input), 0);
}

export default class Wire extends React.Component<Props> {
  setupInstance (ref: SVGElement) {
    if (ref) {
      const { wrapper } = this.props;
      wrapper.setupInstance(ref)
    }
  }

  render() {
    const { wrapper, offset, zoom, path, isSelected, isLoose } = this.props;
    const points = wrapper.getControlPoints();
    const [from, to] = points.map(point => point instanceof Port ? point.getPoint(offset, zoom) : point);
    const type = getWireType(points);
    const direction = wrapper._inverted ? -1 : 1;
    const { d, middle } = describeWire(path, from, to, { direction, zoom, lane: getLane(points, from, to) });
    const setupRef = (ref) => {
      if (ref) {
        ref.wrapper = wrapper;
        ref.type = 'wire';
      }
    }
    return (
      <g
        className={classNames('wirer-wire', `wirer-wire-${type}`, `wirer-type-${type}`, isSelected && 'is-selected', isLoose && 'is-loose')}
        style={{ '--wirer-zoom': zoom } as React.CSSProperties}
        ref={ref => this.setupInstance(ref)}
      >
        {/* the ring is what takes the mouse */}
        {['wirer-wire-ring', 'wirer-wire-cable', 'wirer-wire-core'].map(name => (
          <path key={name} className={name} d={d} type="wire" ref={setupRef} />
        ))}
        {type === 'flow' && middle && (
          <path
            className="wirer-wire-arrow"
            d="M-5 -7 L7 0 L-5 7 Z"
            transform={`translate(${middle.x} ${middle.y}) rotate(${middle.angle}) scale(${zoom})`}
          />
        )}
      </g>
    );
  }
}
