import React from 'react';
import BaseWire from '../../BaseWire';
import { Offset, Position, Zoom } from '../../types';
import Port from '../../Port';
import { classNames } from '../../utils/dom';
import { getShownType } from '../../values';

type Props = {
  wrapper: BaseWire;
  zoom: Zoom;
  offset: Offset;
  isSelected?: boolean;
  /** Still being drawn by the mouse. */
  isLoose?: boolean;
}

const MIN_REACH = 40;
const MAX_REACH = 160;
const MIN_ARROW_LENGTH = 120;

/** How far the curve goes sideways at both ends. The direction is -1 when it is drawn from an input. */
function getReach (from: Position, to: Position, direction: number, zoom: number) {
  const forward = (to.x - from.x) * direction;
  const limit = forward < 0 ? MAX_REACH * zoom : Infinity;
  return Math.min(
    Math.max(MIN_REACH * zoom, Math.abs(forward) / 2),
    limit,
    Math.hypot(to.x - from.x, to.y - from.y) / 2,
  ) * direction;
}

export function describeCurve (from: Position, to: Position, direction = 1, zoom = 1) {
  const reach = getReach(from, to, direction, zoom);
  return ['M', from.x, from.y, 'C', from.x + reach, from.y, to.x - reach, to.y, to.x, to.y].join(' ');
}

/** The middle of the curve, and where it goes there, in degrees. Nothing when the wire is short. */
export function getMiddle (from: Position, to: Position, direction = 1, zoom = 1) {
  const [x, y] = [to.x - from.x, to.y - from.y];
  if (Math.hypot(x, y) < MIN_ARROW_LENGTH * zoom) return undefined;
  const reach = getReach(from, to, direction, zoom);
  const angle = Math.atan2(y * direction, (x - reach) * direction) * 180 / Math.PI;
  return { x: from.x + x / 2, y: from.y + y / 2, angle };
}

const getWireType = (points: (Port | Position)[]) => {
  const types = points.filter((point): point is Port => point instanceof Port).map(getShownType);
  return types.find(type => type !== 'unknown') ?? 'unknown';
};

export default class Wire extends React.Component<Props> {
  setupInstance (ref: SVGElement) {
    if (ref) {
      const { wrapper } = this.props;
      wrapper.setupInstance(ref)
    }
  }

  render() {
    const { wrapper, offset, zoom, isSelected, isLoose } = this.props;
    const points = wrapper.getControlPoints();
    const [from, to] = points.map(point => point instanceof Port ? point.getPoint(offset, zoom) : point);
    const type = getWireType(points);
    const direction = wrapper._inverted ? -1 : 1;
    const d = describeCurve(from, to, direction, zoom);
    const middle = type === 'flow' && getMiddle(from, to, direction, zoom);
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
        {middle && (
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
