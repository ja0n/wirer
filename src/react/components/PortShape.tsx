import React from 'react';
import type { ValueType } from '../../values';

const shapes: Record<ValueType | 'flow', JSX.Element> = {
  flow: <path d="M3 2 L16 9 L3 16 Z" />,
  number: <circle cx="9" cy="9" r="7" />,
  text: <rect x="2.5" y="2.5" width="13" height="13" rx="1.5" />,
  boolean: <path d="M9 0.5 L17.5 9 L9 17.5 L0.5 9 Z" />,
  object: <path d="M5 2 L13 2 L17 9 L13 16 L5 16 L1 9 Z" />,
  list: <circle cx="9" cy="9" r="8" />,
  unknown: <circle cx="9" cy="9" r="7" />,
};

type Props = { type: ValueType | 'flow', style?: React.CSSProperties };

const PortShape = React.forwardRef<any, Props>(({ type, style }, ref) => (
  <>
    {React.cloneElement(shapes[type], { ref, style })}
    {type === 'list' && <circle className="wirer-port-dot" cx="9" cy="9" r="3" />}
  </>
));

export default PortShape;
