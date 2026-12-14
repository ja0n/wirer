import React from 'react';
import ReactDOM from 'react-dom';

const isReact17 = React.version.startsWith('17.');
const { act: actInReact } = isReact17 ? jest.requireActual('react-dom/test-utils') : React as any;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/** Makes the change, renders what follows from it and returns its result. React 18 and later render too late otherwise. */
export function act<T> (change: () => T): T {
  let result: T;
  actInReact(() => { result = change(); });
  return result;
}

export const settle = (ms = 80): Promise<void> => actInReact(() => new Promise(resolve => { setTimeout(resolve, ms); }));

function createRoot (parent: Element) {
  if (!isReact17) return jest.requireActual('react-dom/client').createRoot(parent);
  return {
    render: (element: React.ReactElement) => { ReactDOM.render(element, parent); },
    unmount: () => { ReactDOM.unmountComponentAtNode(parent); },
  };
}

export function mount (element: React.ReactElement) {
  const parent = document.body.appendChild(document.createElement('div'));
  const root = createRoot(parent);
  const render = (element: React.ReactElement) => act(() => root.render(element));
  render(element);
  return {
    render,
    find: <E extends Element = HTMLElement>(selector: string) => Array.from(parent.querySelectorAll<E>(selector)),
    unmount: () => {
      act(() => root.unmount());
      parent.remove();
    },
  };
}

export type Mounted = ReturnType<typeof mount>;

export const click = (target: HTMLElement) => act(() => target.click());

/** Types the value, or picks it from a dropdown, and leaves the field. */
export function change (field: HTMLInputElement | HTMLSelectElement, value: string) {
  act(() => {
    // React ignores a value set through its own property
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, value);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  act(() => { field.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
}
