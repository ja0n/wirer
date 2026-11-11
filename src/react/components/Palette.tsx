import React from 'react';
import Wirer from '../../Wirer';
import type { Addable } from '../../addable';
import SearchList, { dragItem, ItemLabel } from './SearchList';

/** Sidebar with every node that can be added. */
const Palette = ({ canvas }: { canvas: Wirer }) => {
  const [items, setItems] = React.useState<Addable[]>([]);
  // libraries can be registered at any time
  const refresh = React.useCallback(() => setItems(canvas.listAddable()), [canvas]);
  React.useEffect(() => {
    refresh();
    const { root } = canvas;
    const unsubscribe = [root.subscribe(refresh), root.subscribe(refresh, 'functions')];
    return () => unsubscribe.forEach(stop => stop());
  }, [canvas, refresh]);

  const groups = React.useMemo(() => {
    const byGroup = new Map<string, Addable[]>();
    for (const item of items.filter(({ searchOnly }) => !searchOnly)) {
      byGroup.set(item.group, [...(byGroup.get(item.group) ?? []), item]);
    }
    return [...byGroup];
  }, [items]);

  const add = (item: Addable) => {
    canvas.add(item, canvas.getFreeSpot());
    refresh();
  };

  return (
    <aside className="wirer-palette" aria-label="Add nodes" onFocus={event => event.target.matches('input') && refresh()}>
      <SearchList items={items} label="Search nodes" onPick={add}>
        <div className="wirer-search-results">
          {groups.map(([group, members]) => (
            <details key={group} open={members.length <= 10}>
              <summary>{group}</summary>
              {members.map(item => (
                <button key={item.id} type="button" className="wirer-item" title={item.label + (item.detail ?? '')} onClick={() => add(item)} {...dragItem(canvas, item)}>
                  <ItemLabel item={item} />
                </button>
              ))}
            </details>
          ))}
        </div>
      </SearchList>
    </aside>
  );
};

export default Palette;
