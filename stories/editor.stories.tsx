import React from 'react';
import { storiesOf } from '@storybook/react';
import * as Tone from 'tone';
import { Editor } from '../src/react/components';
import toneCatalog from './catalogs/tone.json';

storiesOf('Editor', module).add('Tone.js', () => (
  <div style={{ height: 'calc(100vh - 32px)' }}>
    <Editor
      onLoad={canvas => {
        Object.assign(globalThis, { canvas, Tone });
        canvas.registerLibrary('Tone', toneCatalog, Tone);
      }}
      // shared by the whole page, so stopping the run does not stop it
      onStop={() => Tone.getTransport().stop().cancel()}
    />
  </div>
));
