import React from 'react';
import ReactDOM from 'react-dom';
import { Container } from './react/components';
import Wirer from './Wirer';
import './wirer.css';

type ContainerProps = React.ComponentProps<typeof Container>;

export default function WirerStandalone (id: string, config?: ContainerProps) {
  let canvas: Wirer;

  ReactDOM.render(
    <Container {...config} onLoad={ref => { canvas = ref; }} />,
    document.getElementById(id)
  );

  // Container only creates the canvas once its svg is mounted, so the first render is empty
  canvas.render.forceUpdate();

  return canvas;
}
