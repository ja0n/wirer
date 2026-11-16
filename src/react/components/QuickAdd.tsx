import React from 'react';
import { WirerContext } from './Container';
import SearchList from './SearchList';
import type { PickerRequest } from '../../Render';

const NAME_OUTPUT = { id: 'name output', label: 'Name this output', fill: 'var(--wirer-variable)' };

const NamePrompt = ({ name, onSubmit }: { name: string, onSubmit: (name: string) => void }) => (
  <form
    className="wirer-name-prompt"
    onSubmit={event => {
      event.preventDefault();
      onSubmit(new FormData(event.currentTarget).get('name') as string);
    }}
  >
    <label>
      Name this output
      <input className="wirer-input" name="name" defaultValue={name} autoFocus autoComplete="off" required />
    </label>
    <button type="submit" className="wirer-chip">Save name</button>
  </form>
);

const WIDTH = 300;
const HEIGHT = 300;

/** Search list opened by a double click, a wire dropped on empty space or a node's member name. */
const QuickAdd = () => {
  const wirer = React.useContext(WirerContext);
  const { render } = wirer;
  const [request, setRequest] = React.useState<PickerRequest>(null);
  const previousFocus = React.useRef<Element>(null);

  React.useEffect(() => {
    render.openPicker = request => {
      if (request) previousFocus.current = document.activeElement;
      else (previousFocus.current as HTMLElement)?.focus?.();
      setRequest(request);
    };
    return () => { render.openPicker = null; };
  }, [render]);
  React.useEffect(() => request?.onClose, [request]);

  const items = React.useMemo(
    () => {
      if (!request) return null;
      const { items, from } = request;
      const canName = from?.type === 'data' && from.direction === 'out' && !from.isAdder;
      return items ?? [...wirer.listAddable(from), ...canName ? [NAME_OUTPUT] : []];
    },
    [request, wirer]
  );
  if (!request) return null;

  const { x, y, from, label = 'Search nodes', onPick, naming } = request;
  const { x: width, y: height } = render.getCanvasSize();

  const close = () => {
    setRequest(null);
    render.discardWire();
  };
  const closeAndRestore = () => {
    close();
    (previousFocus.current as HTMLElement)?.focus?.();
  };
  const pick = item => {
    if (item === NAME_OUTPUT) return setRequest({ ...request, naming: from });
    closeAndRestore();
    if (onPick) onPick(item.id);
    else wirer.add(item, render.toCanvas({ x, y }), from);
  };

  const saveName = (name: string) => {
    closeAndRestore();
    const { id } = wirer.nameOutput(naming, name);
    // a dropped wire asked for something to appear there
    if (from) wirer.add({ refNode: 'getVariable', inputs: { variable: id } }, render.toCanvas({ x, y }));
  };

  return (
    <div
      key={`${x} ${y}`}
      className="wirer-quick-add"
      style={{
        left: Math.max(0, Math.min(x, width - WIDTH)),
        top: Math.max(0, Math.min(y, height - HEIGHT)),
        width: WIDTH,
        maxHeight: HEIGHT,
      }}
      onKeyDown={event => event.key === 'Escape' && closeAndRestore()}
      onBlur={event => !event.currentTarget.contains(event.relatedTarget as Element) && close()}
    >
      {naming
        ? <NamePrompt name={wirer.getNamedOutput(naming)?.name ?? ''} onSubmit={saveName} />
        : <SearchList items={items} label={label} onPick={pick} autoFocus />}
    </div>
  );
};

export default QuickAdd;
