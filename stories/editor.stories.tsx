import React from 'react';
import { storiesOf } from '@storybook/react';
import * as Tone from 'tone';
import { Editor } from '../src/react/components';
import toneCatalog from './catalogs/tone.json';
import strumFlow from './flows/tone-strum.json';

const ToneEditor = ({ flow }: { flow?: any }) => (
  <div style={{ height: 'calc(100vh - 32px)' }}>
    <Editor
      onLoad={canvas => {
        Object.assign(globalThis, { canvas, Tone });
        canvas.registerLibrary('Tone', toneCatalog, Tone);
        if (flow) canvas.loadJSON(flow);
      }}
      // shared by the whole page, so stopping the run does not stop it
      onStop={() => Tone.getTransport().stop().cancel()}
    />
  </div>
);

storiesOf('Editor', module)
  .add('Tone.js', () => <ToneEditor />)
  .add('Functions', () => <ToneEditor flow={strumFlow} />);
