import React from 'react';
import NodeModel from '../../Node';
import PortModel from '../../Port';
import { WirerContext } from './Container';

import { _p } from '../../utils/points';
type Props = { node: NodeModel, type: string, direction: string };

const PortList = ({ node, type, direction }: Props) => {
  const portKey = `${type === 'flow' ? 'flow_' : ''}${direction}`;
  return (
    <React.Fragment>
      {node.getPorts(portKey).map((port, index) => (
        <Port key={index} port={port} />
      ))}
    </React.Fragment>
  );
};

const Port = ({ port }: { port: PortModel }) => {
  const wirer = React.useContext(WirerContext);
  const themeStyles = wirer.render.themeStyles;
  const circleStyles = {...themeStyles.nodePortCircle, r: 8, fill: port.color };

  const description = [port.label, port.dataType].filter(Boolean).join(': ');

  return (
    <svg style={themeStyles.nodePortContainer}>
      {/* shortcut: names only show on hover, until the node layout has room for labels */}
      {description && <title>{description}</title>}
      <circle style={circleStyles} ref={ ref => port.setupInstance(ref) } />
    </svg>
  );
};

export default PortList;