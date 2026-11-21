import React from 'react';
import { uid } from 'react-uid';
import Wirer from '../../Wirer';
import Container, { EditorContext } from './Container';
import Details from './Details';
import Palette from './Palette';
import ProblemList from './ProblemList';
import QuickAdd from './QuickAdd';
import SelectionBar from './SelectionBar';
import ZoomControls from './ZoomControls';
import { CALL, ENTRY, RETURN } from '../../functions';
import { classNames } from '../../utils/dom';
import { _p } from '../../utils/points';

type Props = React.ComponentProps<typeof Container> & {
  /** Called before a run, returns what `context value` nodes can read. */
  onRun?: (canvas: Wirer) => Record<string, any> | void;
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

const RunButtons = ({ canvas, onRun, onStop }: { canvas: Wirer } & Pick<Props, 'onRun' | 'onStop'>) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update, 'run'), [canvas]);

  const stop = () => {
    canvas.reset();
    onStop?.(canvas);
  };
  const run = () => {
    stop();
    canvas.run(onRun?.(canvas)).catch(console.error);
  };

  return (
    <>
      <button type="button" className="is-primary" onClick={run}>Run</button>
      <button type="button" disabled={!canvas.isRunning} onClick={stop}>Stop</button>
    </>
  );
};

const FIRST_NODES = ['start', ENTRY, RETURN];

/** Says how to begin while there is nothing but the first nodes. */
const EmptyHint = ({ canvas, hasPalette }: { canvas: Wirer, hasPalette: boolean }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update, 'flow'), [canvas]);
  if (canvas.nodes.some(({ _refNode }) => !FIRST_NODES.includes(_refNode))) return null;
  return <p className="wirer-hint">Double-click to add a node{hasPalette && ', or drag one from the left'}.</p>;
};

/** Says which function is open, and leads back. */
const FunctionTab = ({ canvas }: { canvas: Wirer }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.root.subscribe(update, 'functions'), [canvas]);
  if (!canvas.definition) return null;
  return (
    <nav className="wirer-tab" aria-label="Open function">
      <button type="button" onClick={() => canvas.open()}>Main flow</button>
      <span>{canvas.definition.name}</span>
    </nav>
  );
};

/** The place of the node that stands for the function, as the distances for `inset()`. */
function getMotion (from: Wirer, to: Wirer): { className: string, style: React.CSSProperties } | undefined {
  const { openedBy } = to.root;
  const isOpening = !!to.definition;
  const [outside, inside] = isOpening ? [from, to] : [to, from];
  const uses = outside.nodes.filter(({ _refNode, inputs }) => _refNode === CALL && inputs.function === inside.definition?.id);
  const node = uses.includes(openedBy) ? openedBy : uses[0];
  if (!node) return undefined;

  const { offset, zoom } = outside.render;
  const { x: width, y: height } = outside.render.getCanvasSize();
  const start = _p.multiply(_p.add(node, offset), zoom);
  const end = _p.add(start, _p.multiply([node.cfg.width, node.cfg.height], zoom));
  const edges = [start.y, width - end.x, height - end.y, start.x].map(edge => `${Math.max(0, Math.round(edge))}px`);
  return { className: isOpening ? 'is-opening' : 'is-leaving', style: { '--wirer-node': edges.join(' ') } as React.CSSProperties };
}

function useView (canvas?: Wirer) {
  const [view, setView] = React.useState<{ shown?: Wirer, motion?: ReturnType<typeof getMotion> }>({});
  React.useEffect(() => {
    if (!canvas) return undefined;
    let { shown } = canvas;
    setView({ shown });
    return canvas.subscribe(() => {
      const motion = getMotion(shown, canvas.shown);
      shown = canvas.shown;
      setView({ shown, motion });
    }, 'view');
  }, [canvas]);
  return view;
}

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
const Editor = ({ onLoad, onRun, onStop, className, width, height, ...props }: Props) => {
  const [canvas, setCanvas] = React.useState<Wirer>(null);
  const [isAdding, setAdding] = React.useState(true);
  const [hasDetails, setDetails] = React.useState(true);
  const { shown = canvas, motion } = useView(canvas);
  const { ref, isFilling, size } = useSize(width, height);

  return (
    <div className={classNames('wirer-editor', isFilling && 'is-filling', className)}>
      <div className="wirer-toolbar">
        <button type="button" aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>Add</button>
        {canvas && (
          <>
            <div className="wirer-toolbar-group"><RunButtons canvas={canvas} onRun={onRun} onStop={onStop} /></div>
            <div className="wirer-toolbar-group"><HistoryButtons canvas={canvas} /></div>
            <ProblemList canvas={canvas} />
          </>
        )}
        <button type="button" aria-expanded={hasDetails} onClick={() => setDetails(!hasDetails)}>Details</button>
      </div>
      <div className="wirer-workspace">
        {isAdding && canvas && <Palette canvas={shown} />}
        <div ref={ref} className="wirer-stage">
          <div key={!shown || shown === canvas ? 'main' : uid(shown)} className={classNames('wirer-view', motion?.className)} style={motion?.style}>
            <EditorContext.Provider value>
              <Container
                {...props}
                {...size}
                canvas={shown ?? props.canvas}
                onLoad={loaded => {
                  // also called when the main flow is shown again
                  if (canvas) return;
                  onLoad?.(loaded);
                  setCanvas(loaded);
                }}
              >
                {shown && <EmptyHint canvas={shown} hasPalette={isAdding} />}
                {shown && <FunctionTab canvas={shown} />}
                <SelectionBar />
                <ZoomControls />
                <QuickAdd />
              </Container>
            </EditorContext.Provider>
          </div>
        </div>
        {hasDetails && canvas && <Details canvas={canvas} />}
      </div>
    </div>
  );
};

export default Editor;
