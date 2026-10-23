import React from 'react';
import { storiesOf } from '@storybook/react';
import { Container, Node } from '../src/react/components';
import alertFlows from './flows/alert-flows.json';

const TailwindNode = props => (
  <Node {...props} className="rounded-md border-sky-900 bg-white shadow-lg" />
);

const load = canvas => window.setTimeout(() => canvas.loadJSON(alertFlows[0]), 0);

storiesOf('Theming', module)
  .add('CSS variables', () => (
    <>
      <style>{'.wirer { --wirer-bench: #fff; --wirer-ink: #14532d; --wirer-cable: #14532d; }'}</style>
      <Container onLoad={load} />
    </>
  ))
  .add('Tailwind', () => (
    <>
      <link rel="stylesheet" href="/themes/tailwind.css" />
      <Container
        className="overflow-hidden rounded-xl [--wirer-bench:var(--color-sky-50)] [--wirer-cable:var(--color-sky-900)]"
        renderNode={TailwindNode}
        onLoad={load}
      />
    </>
  ));
