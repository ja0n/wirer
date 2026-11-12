import React from 'react';
import { WirerContext } from './Container';

/** Actions for several selected nodes. */
const SelectionBar = () => {
  const wirer = React.useContext(WirerContext);
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => wirer.subscribe(update, 'selection'), [wirer]);
  const { selection, selectionProblem } = wirer.render;
  if (selection.length < 2 && !selectionProblem) return null;

  return (
    <div className="wirer-selection-area">
      {selectionProblem && <p role="alert" className="wirer-selection-problem">{selectionProblem}</p>}
      <div className="wirer-selection" role="group" aria-label="Selected nodes">
        <span role="status">{selection.length} selected</span>
        {wirer.canOpen && <button type="button" title="Make function (Ctrl+G)" onClick={() => wirer.groupSelection()}>Make function</button>}
        <button type="button" title="Duplicate (Ctrl+D)" onClick={() => wirer.pasteNodes(wirer.copyNodes())}>Duplicate</button>
        <button type="button" title="Delete (Del)" onClick={() => wirer.removeNodes(selection)}>Delete</button>
      </div>
    </div>
  );
};

export default SelectionBar;
