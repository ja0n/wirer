import React from 'react';
import type { ValueType } from '../../values';

const shapes: Record<ValueType | 'flow', JSX.Element> = {
  flow: <path d="M-0.5 1 L10 1 L18.5 9 L10 17 L-0.5 17 Z" />,
  number: <circle cx="9" cy="9" r="6.75" />,
  text: <rect x="3" y="3" width="12" height="12" rx="1.5" />,
  boolean: <path d="M9 0.75 L17.25 9 L9 17.25 L0.75 9 Z" />,
  object: <path d="M5.25 2.5 L12.75 2.5 L16.5 9 L12.75 15.5 L5.25 15.5 L1.5 9 Z" />,
  list: <rect x="4.5" y="1" width="9" height="16" rx="4.5" />,
  unknown: <circle cx="9" cy="9" r="6.75" />,
};

const HOLE = 0.5;
// white is hard to see on the yellow of the flow
const FLOW_HOLE = 0.62;

type Props = {
  type: ValueType | 'flow',
  /** Nothing is plugged in. */
  isOpen?: boolean,
  style?: React.CSSProperties,
};

const PortShape = ({ type, isOpen, style }: Props) => (
  <g className="wirer-port-shape">
    {React.cloneElement(shapes[type], { style })}
    {isOpen && React.cloneElement(shapes[type], {
      className: 'wirer-port-hole',
      transform: `translate(9 9) scale(${type === 'flow' ? FLOW_HOLE : HOLE}) translate(-9 -9)`,
    })}
  </g>
);

export default PortShape;
