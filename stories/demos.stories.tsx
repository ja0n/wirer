import React from 'react';
import { storiesOf } from '@storybook/react';
import * as Tone from 'tone';
import { Editor } from '../src/react/components';
import toneCatalog from './catalogs/tone.json';
import beatMachine from './flows/beat-machine.json';
import fractalTree from './flows/fractal-tree.json';
import mandelbrot from './flows/mandelbrot.json';

/** The editor next to what its flow draws, which it reaches as the context value `ctx`. */
const Demo = ({ flow, hint }: { flow: any, hint: string }) => {
  const stage = React.useRef<HTMLCanvasElement>(null);

  // shared by the whole page, so stopping the run does not stop it
  const stopMusic = () => { Tone.getTransport().stop().cancel(); };
  React.useEffect(() => stopMusic, []);

  const clear = () => {
    // also takes back what a stopped run did to the context
    stage.current.width = stage.current.width;
    return { ctx: stage.current.getContext('2d') };
  };

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 32px)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Editor
          onLoad={canvas => {
            Object.assign(globalThis, { canvas, Tone });
            canvas.registerLibrary('Tone', toneCatalog, Tone);
            canvas.loadJSON(flow);
            // the nodes have no size before they are drawn
            setTimeout(() => canvas.render.fit());
          }}
          onRun={clear}
          onStop={stopMusic}
        />
      </div>
      <div style={{ width: 460, font: '14px/20px Recursive, sans-serif' }}>
        <canvas ref={stage} width={460} height={460} style={{ display: 'block', background: '#fff', outline: '1px solid #000' }} />
        <p>{hint}</p>
      </div>
    </div>
  );
};

storiesOf('Demos', module)
  .add('Fractal tree', () => (
    <Demo
      flow={fractalTree}
      hint="Press Run. Then change angle or shrink under Variables and run it again, or double-click branch to see how it calls itself."
    />
  ))
  .add('Beat machine', () => (
    <Demo
      flow={beatMachine}
      hint="Press Run, then zoom in on the lists and change them while it plays: how loud the kick and the hi-hat are on each beat, and the notes of the tune."
    />
  ))
  .add('Mandelbrot', () => (
    <Demo
      flow={mandelbrot}
      hint="Press Run and watch it fill in, every pixel goes through the flow. A smaller size under Variables gives a sharper picture, but half the size takes four times as long."
    />
  ));
