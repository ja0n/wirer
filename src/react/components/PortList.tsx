import React from 'react';
import NodeModel from '../../Node';
import PortModel from '../../Port';
import { formatValue, getShownType } from '../../values';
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

/** What the port is, and what last came out of it or, for an input, of the output it is wired to. */
function describePort (port: PortModel) {
  const [connection] = port.direction === 'in' ? port.connections : [];
  const source = connection ? port.node.wirer?.getNode(connection.nodeId)?.getPort('out', connection.id) : port;
  const name = [port.label, port.dataType].filter(Boolean).join(': ');
  return [name, port.type === 'data' && source?.last && `Last value: ${formatValue(source.last.value)}`].filter(Boolean).join('\n');
}

export const Port = ({ port }: { port: PortModel }) => {
  const { themeStyles } = React.useContext(WirerContext).render;
  const style = { ...(port.color && { '--wirer-port-color': port.color }), ...themeStyles.nodePortContainer };
  // values change without a render, so they are read when the mouse gets there
  const [, refresh] = React.useReducer((count: number) => count + 1, 0);
  const description = describePort(port);
  const shown = getShownType(port);

  return (
    <svg className={`wirer-port wirer-port-${port.type} wirer-type-${shown}`} style={style} viewBox="0 0 18 18" onMouseEnter={refresh}>
      {description && <title>{description}</title>}
      {/* larger than the shape, to be easy to hit */}
      <circle className="wirer-port-target" cx="9" cy="9" r="14" ref={ref => ref && port.setupInstance(ref)} />
      <PortShape type={shown} isOpen={!port.connections.length} style={themeStyles.nodePortCircle} />
    </svg>
  );
};

export default PortList;
