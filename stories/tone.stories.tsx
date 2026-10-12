import React from 'react';
import { storiesOf } from '@storybook/react';
import * as Tone from 'tone';
import { Container } from '../src/react/components';
import toneCatalog from './catalogs/tone.json';
import toneFlows from './flows/tone-flows.json';

const ToneExample = () => {
  const canvasRef = React.useRef(null);

  const stop = () => {
    canvasRef.current.reset();
    // shared by the whole page, so reset does not stop it
    Tone.getTransport().stop().cancel();
  };

  const run = () => {
    stop();
    canvasRef.current.run();
  };

  const load = (index: number) => {
    stop();
    canvasRef.current.loadJSON(toneFlows[index]);
  };

  return (
    <div id="container">
      <Container
        width={1100}
        onLoad={canvas => {
          canvasRef.current = canvas;
          Object.assign(globalThis, { canvas, Tone });
          canvas.registerLibrary('Tone', toneCatalog, Tone);
          window.setTimeout(() => load(0), 0);
        }}
      />
      <ul className="button-list">
        <li><button id="run" type="button" onClick={run}>run</button></li>
        <li><button id="stop" type="button" onClick={stop}>stop</button></li>
        <li className="separator"></li>
        <li><button type="button" onClick={() => load(0)}>single note</button></li>
        <li><button type="button" onClick={() => load(1)}>loop</button></li>
      </ul>
    </div>
  );
};

storiesOf('Examples', module).add('Tone.js', () => <ToneExample />);
