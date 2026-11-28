import React from 'react';
import { storiesOf } from '@storybook/react';
import * as Tone from 'tone';
import { Editor } from '../src/react/components';
import pageCatalog from './catalogs/page.json';
import toneCatalog from './catalogs/tone.json';
import beatMachine from './flows/beat-machine.json';
import fractalTree from './flows/fractal-tree.json';
import mandelbrot from './flows/mandelbrot.json';
import page from './flows/page.json';

type DemoProps = {
  flow: any;
  hint: string;
  children: React.ReactNode;
  /** Resets what the flow works on, and returns it as context values. */
  onRun: () => Record<string, any>;
};

/** The editor next to what its flow works on. */
const Demo = ({ flow, hint, children, onRun }: DemoProps) => {

  // shared by the whole page, so stopping the run does not stop it
  const stopMusic = () => { Tone.getTransport().stop().cancel(); };
  React.useEffect(() => stopMusic, []);

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 32px)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Editor
          onLoad={canvas => {
            Object.assign(globalThis, { canvas, Tone });
            canvas.registerLibrary('Tone', toneCatalog, Tone);
            canvas.registerLibrary('page', pageCatalog);
            canvas.loadJSON(flow);
            // the nodes have no size before they are drawn
            setTimeout(() => canvas.render.fit());
          }}
          onRun={onRun}
          onStop={stopMusic}
        />
      </div>
      <div style={{ width: 460, font: '14px/20px Recursive, sans-serif' }}>
        {children}
        <p>{hint}</p>
      </div>
    </div>
  );
};

const DrawingDemo = (props: Pick<DemoProps, 'flow' | 'hint'>) => {
  const stage = React.useRef<HTMLCanvasElement>(null);
  const clear = () => {
    // also takes back what a stopped run did to the context
    stage.current.width = stage.current.width;
    return { ctx: stage.current.getContext('2d') };
  };

  return (
    <Demo {...props} onRun={clear}>
      <canvas ref={stage} width={460} height={460} style={{ display: 'block', background: '#fff', outline: '1px solid #000' }} />
    </Demo>
  );
};

const PAGE = `
  <label>Your name <input value="Ada"></label>
  <button type="button">Say hello</button>
  <p role="status">Press Run to make this work.</p>
`;

const PageDemo = (props: Pick<DemoProps, 'flow' | 'hint'>) => {
  const stage = React.useRef<HTMLDivElement>(null);
  const open = () => {
    // new elements, the old ones still have the listeners of the last run
    stage.current.innerHTML = PAGE;
    const [field, button, message] = ['input', 'button', 'p'].map(name => stage.current.querySelector(name));
    message.textContent = 'Press the button or change the name.';
    return { field, button, message };
  };
  React.useEffect(() => { stage.current.innerHTML = PAGE; }, []);

  return (
    <Demo {...props} onRun={open}>
      <div ref={stage} style={{ padding: 24, background: '#fff', outline: '1px solid #000' }} />
    </Demo>
  );
};

storiesOf('Demos', module)
  .add('Fractal tree', () => (
    <DrawingDemo
      flow={fractalTree}
      hint="Press Run. Then change angle or shrink under Variables and run it again, or double-click branch to see how it calls itself."
    />
  ))
  .add('Beat machine', () => (
    <DrawingDemo
      flow={beatMachine}
      hint="Press Run, then zoom in on the lists and change them while it plays: how loud the kick and the hi-hat are on each beat, and the notes of the tune."
    />
  ))
  .add('Mandelbrot', () => (
    <DrawingDemo
      flow={mandelbrot}
      hint="Press Run and watch it fill in, every pixel goes through the flow. A smaller size under Variables gives a sharper picture, but half the size takes four times as long."
    />
  ))
  .add('Wire up a page', () => (
    <PageDemo
      flow={page}
      hint="Press Run, then use the button and the text field. Double-click greet to change what it says, also while the page is in use."
    />
  ));
