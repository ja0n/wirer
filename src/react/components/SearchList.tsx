import React from 'react';
import type Wirer from '../../Wirer';
import { search, Addable } from '../../addable';
import { classNames } from '../../utils/dom';

export type SearchItem = {
  id: string;
  label: string;
  group?: string;
  verb?: string;
  detail?: string;
  fill?: string;
  searchOnly?: boolean;
  isCurrent?: boolean;
};

/** Lets an element be dragged to the canvas to add the item there. */
export const dragItem = (canvas: Wirer, item: Addable) => ({
  draggable: true,
  onDragStart: (event: React.DragEvent) => {
    // Firefox only drags elements that carry data
    event.dataTransfer.setData('text/plain', item.label);
    canvas.render.draggedItem = item;
  },
  onDragEnd: () => { canvas.render.draggedItem = null; },
});

type ItemProps = { item: SearchItem };

export const ItemLabel = ({ item: { fill, verb, label, detail } }: ItemProps) => (
  <>
    {fill && <span className="wirer-item-kind" style={{ background: fill }} />}
    <span className={classNames('wirer-item-label', (verb || !fill) && 'is-code')}>
      {verb && <b>{verb} </b>}{label}<span className="wirer-item-detail">{detail}</span>
    </span>
  </>
);

type Props<T> = {
  items: T[];
  label: string;
  onPick: (item: T) => void;
  autoFocus?: boolean;
  /** Shown in place of the results while nothing is typed. */
  children?: React.ReactNode;
};

const LIMIT = 50;
let lastId = 0;

const SearchList = <T extends SearchItem>({ items, label, onPick, autoFocus, children }: Props<T>) => {
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [id] = React.useState(() => `wirer-search-${lastId++}`);
  const activeRef = React.useRef<HTMLLIElement>(null);

  const matches = React.useMemo(() => search(items, query), [items, query]);
  const shown = matches.slice(0, LIMIT);
  const isBrowsing = children && !query.trim();

  React.useEffect(() => { activeRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [active]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && shown.length) {
      event.preventDefault();
      setActive((active + step + shown.length) % shown.length);
    }
    if (event.key === 'Enter' && !isBrowsing && shown[active]) {
      event.preventDefault();
      onPick(shown[active]);
    }
  };

  return (
    <div className="wirer-search">
      <input
        className="wirer-input"
        role="combobox"
        aria-label={label}
        aria-expanded={!isBrowsing}
        aria-controls={id}
        aria-activedescendant={!isBrowsing && shown[active] ? `${id}-${active}` : undefined}
        placeholder={label}
        value={query}
        autoFocus={autoFocus}
        onChange={event => { setQuery(event.target.value); setActive(0); }}
        onKeyDown={handleKeyDown}
      />
      {isBrowsing ? children : (
        // keeps the focus in the input
        <div className="wirer-search-results" onMouseDown={event => event.preventDefault()}>
          <ul id={id} role="listbox" aria-label={label}>
            {shown.map((item, index) => (
              <li
                key={item.id}
                id={`${id}-${index}`}
                ref={index === active ? activeRef : undefined}
                role="option"
                aria-selected={index === active}
                className="wirer-item"
                title={item.label + (item.detail ?? '')}
                onClick={() => onPick(item)}
              >
                <ItemLabel item={item} />
                {item.isCurrent && <span className="wirer-item-current">current</span>}
              </li>
            ))}
          </ul>
          {!shown.length && <p className="wirer-search-note">Nothing matches. Try a shorter word.</p>}
          {matches.length > LIMIT && (
            <p className="wirer-search-note">{matches.length - LIMIT} more, keep typing to narrow it down.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchList;
