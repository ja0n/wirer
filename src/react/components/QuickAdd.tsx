import React from 'react';
import { WirerContext } from './Container';
import SearchList from './SearchList';
import type { PickerRequest } from '../../Render';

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
      previousFocus.current = document.activeElement;
      setRequest(request);
    };
    return () => { render.openPicker = null; };
  }, [render]);

  const items = React.useMemo(
    () => request && (request.items ?? wirer.listAddable(request.from)),
    [request, wirer]
  );
  if (!request) return null;

  const { x, y, from, label = 'Search nodes', onPick } = request;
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
    closeAndRestore();
    if (onPick) onPick(item.id);
    else wirer.add(item, render.toCanvas({ x, y }), from);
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
      <SearchList items={items} label={label} onPick={pick} autoFocus />
    </div>
  );
};

export default QuickAdd;
