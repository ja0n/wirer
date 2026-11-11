import React from 'react';
import { WirerContext } from './Container';

const STEP = 1.25;

const ZoomControls = () => {
  const wirer = React.useContext(WirerContext);
  const { render } = wirer;
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => wirer.subscribe(update, 'zoom'), [wirer]);

  return (
    <div className="wirer-zoom" role="group" aria-label="View">
      <button type="button" aria-label="Zoom out" onClick={() => render.setZoom(render.zoom / STEP)}>−</button>
      <button type="button" title="Back to 100%" onClick={() => render.setZoom(1)}>{Math.round(render.zoom * 100)}%</button>
      <button type="button" aria-label="Zoom in" onClick={() => render.setZoom(render.zoom * STEP)}>+</button>
      <button type="button" title="Show every node" onClick={() => render.fit()}>Fit</button>
    </div>
  );
};

export default ZoomControls;
