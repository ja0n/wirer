import React from 'react';
import Wirer from '../../Wirer';
import Container from './Container';
import Palette from './Palette';
import ProblemList from './ProblemList';
import QuickAdd from './QuickAdd';
import VariablesPanel from './VariablesPanel';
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

const Editor = ({ onLoad, onStop, className, ...props }: Props) => {
  const [canvas, setCanvas] = React.useState<Wirer>(null);
  const [isAdding, setAdding] = React.useState(true);
  const [hasVariables, setVariables] = React.useState(true);

  const stop = () => {
    canvas.reset();
    onStop?.(canvas);
  };
  const run = () => {
    stop();
    canvas.run().catch(console.error);
  };

  return (
    <div className={classNames('wirer-editor', className)}>
      <div className="wirer-toolbar">
        <button type="button" aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>Add</button>
        <button type="button" className="is-primary" disabled={!canvas} onClick={run}>Run</button>
        <button type="button" disabled={!canvas} onClick={stop}>Stop</button>
        <button type="button" aria-expanded={hasVariables} onClick={() => setVariables(!hasVariables)}>Variables</button>
        {canvas && <HistoryButtons canvas={canvas} />}
        {canvas && <ProblemList canvas={canvas} />}
      </div>
      <div className="wirer-workspace">
        {isAdding && canvas && <Palette canvas={canvas} />}
        <Container
          {...props}
          onLoad={canvas => {
            onLoad?.(canvas);
            setCanvas(canvas);
          }}
        >
          <QuickAdd />
        </Container>
        {hasVariables && canvas && <VariablesPanel canvas={canvas} />}
      </div>
    </div>
  );
};

export default Editor;
