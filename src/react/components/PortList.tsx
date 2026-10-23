import React from 'react';
import NodeModel from '../../Node';
import PortModel from '../../Port';
import { getShownType } from '../../values';
import { WirerContext } from './Container';
import PortShape from './PortShape';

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

export const Port = ({ port }: { port: PortModel }) => {
  const { themeStyles } = React.useContext(WirerContext).render;
  const style = { ...(port.color && { '--wirer-port-color': port.color }), ...themeStyles.nodePortContainer };
  const description = [port.label, port.dataType].filter(Boolean).join(': ');
  const shown = getShownType(port);

  return (
    <svg className={`wirer-port wirer-port-${port.type} wirer-type-${shown}`} style={style} viewBox="0 0 18 18">
      {description && <title>{description}</title>}
      {/* the element changes with the type, and the port has to follow it */}
      <PortShape key={shown} type={shown} style={themeStyles.nodePortCircle} ref={ref => ref && port.setupInstance(ref)} />
    </svg>
  );
};

export default PortList;
