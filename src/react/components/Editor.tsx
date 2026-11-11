import React from 'react';
import Wirer from '../../Wirer';
import Container from './Container';
import Palette from './Palette';
import ProblemList from './ProblemList';
import QuickAdd from './QuickAdd';
import SelectionBar from './SelectionBar';
import VariablesPanel from './VariablesPanel';
import ZoomControls from './ZoomControls';
import { classNames } from '../../utils/dom';

type Props = React.ComponentProps<typeof Container> & {
  /** Called after a run is stopped, for what the flow started outside of it. */
  onStop?: (canvas: Wirer) => void;
};

const HistoryButtons = ({ canvas }: { canvas: Wirer }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update, 'history'), [canvas]);
  const { history } = canvas;

  return (
    <>
      <button type="button" title="Undo (Ctrl+Z)" disabled={!history.canUndo} onClick={() => history.undo()}>Undo</button>
      <button type="button" title="Redo (Ctrl+Shift+Z)" disabled={!history.canRedo} onClick={() => history.redo()}>Redo</button>
    </>
  );
};

const RunButtons = ({ canvas, onStop }: { canvas: Wirer, onStop?: Props['onStop'] }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update, 'run'), [canvas]);

  const stop = () => {
    canvas.reset();
    onStop?.(canvas);
  };
  const run = () => {
    stop();
    canvas.run().catch(console.error);
  };

  return (
    <>
      <button type="button" className="is-primary" onClick={run}>Run</button>
      <button type="button" disabled={!canvas.isRunning} onClick={stop}>Stop</button>
    </>
  );
};

/** Says how to begin while there is nothing but Start. */
const EmptyHint = ({ canvas, hasPalette }: { canvas: Wirer, hasPalette: boolean }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update, 'flow'), [canvas]);
  if (canvas.nodes.some(({ _refNode }) => _refNode !== 'start')) return null;
  return <p className="wirer-hint">Double-click to add a node{hasPalette && ', or drag one from the left'}.</p>;
};

/** Follows the size of the element unless a size was given. */
function useSize (width?: number, height?: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState<{ width?: number, height?: number }>({});
  const isFilling = width === undefined && height === undefined;

  React.useEffect(() => {
    if (!isFilling || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setSize({ width, height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isFilling]);

  return { ref, isFilling, size: isFilling ? size : { width, height } };
}

/** Fills its parent, or gives the canvas the `width` and `height`. */
const Editor = ({ onLoad, onStop, className, width, height, ...props }: Props) => {
  const [canvas, setCanvas] = React.useState<Wirer>(null);
  const [isAdding, setAdding] = React.useState(true);
  const [hasVariables, setVariables] = React.useState(true);
  const { ref, isFilling, size } = useSize(width, height);

  return (
    <div className={classNames('wirer-editor', isFilling && 'is-filling', className)}>
      <div className="wirer-toolbar">
        <button type="button" aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>Add</button>
        {canvas && (
          <>
            <div className="wirer-toolbar-group"><RunButtons canvas={canvas} onStop={onStop} /></div>
            <div className="wirer-toolbar-group"><HistoryButtons canvas={canvas} /></div>
            <ProblemList canvas={canvas} />
          </>
        )}
        <button type="button" aria-expanded={hasVariables} onClick={() => setVariables(!hasVariables)}>Variables</button>
      </div>
      <div className="wirer-workspace">
        {isAdding && canvas && <Palette canvas={canvas} />}
        <div ref={ref} className="wirer-stage">
          <Container
            {...props}
            {...size}
            onLoad={canvas => {
              onLoad?.(canvas);
              setCanvas(canvas);
            }}
          >
            {canvas && <EmptyHint canvas={canvas} hasPalette={isAdding} />}
            <SelectionBar />
            <ZoomControls />
            <QuickAdd />
          </Container>
        </div>
        {hasVariables && canvas && <VariablesPanel canvas={canvas} />}
      </div>
    </div>
  );
};

export default Editor;
