import React from 'react';
import { WirerContext } from './Container';

/** Actions for several selected nodes. */
const SelectionBar = () => {
  const wirer = React.useContext(WirerContext);
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => wirer.subscribe(update, 'selection'), [wirer]);
  const { selection } = wirer.render;
  if (selection.length < 2) return null;

  return (
    <div className="wirer-selection" role="group" aria-label="Selected nodes">
      <span role="status">{selection.length} selected</span>
      <button type="button" title="Duplicate (Ctrl+D)" onClick={() => wirer.pasteNodes(wirer.copyNodes())}>Duplicate</button>
      <button type="button" title="Delete (Del)" onClick={() => wirer.removeNodes(selection)}>Delete</button>
    </div>
  );
};

export default SelectionBar;
