import React from 'react';
import { uid } from 'react-uid';
import Wire from './Wire';

const Connections = ({ connections, canvas, path }) => connections.map(wire => (
  <Wire
    key={uid(wire)}
    wrapper={wire}
    zoom={canvas.render.zoom}
    offset={canvas.render.offset}
    path={path}
    isSelected={wire === canvas.render.selectedWire}
    isLoose={wire === canvas.render.looseWire}
  />
));

export default Connections;
