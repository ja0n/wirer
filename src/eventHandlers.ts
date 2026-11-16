import BaseWire from './BaseWire';
import { canWire } from './addable';
import History from './History';
import Node from './Node';
import { CALL } from './functions';
import type Port from './Port';
import Render from './Render';
import { TargetElement } from './types';
import { getParentSvg, inIframe } from './utils/dom';
import { _p } from './utils/points';

const normalizeEvent = (event: MouseEvent) => {
  // @ts-ignore
  if (event.x == undefined) event.x = event.clientX;
  // @ts-ignore
  if (event.y == undefined) event.y = event.clientY;
};

/** Returns a function that removes the listeners. */
export function registerEvents (this: Render) {
  const svg = this._svg;
  const removers: (() => void)[] = [];
  const listen = (target: EventTarget, type: string, listener: (event: any) => void, options?: AddEventListenerOptions) => {
    target.addEventListener(type, listener, options);
    removers.push(() => target.removeEventListener(type, listener, options));
  };

  listen(svg, 'mousedown', onMouseDown.bind(this));
  listen(svg, 'mouseup', onMouseUp.bind(this));
  listen(svg, 'mousemove', onMouseMove.bind(this));
  listen(svg, 'mouseover', ({ target }) => {
    if (!this.isState('attaching')) this.tracePort(target.type === 'port' ? target.wrapper : undefined);
  });
  listen(svg, 'mouseleave', () => {
    this.pointer = null;
    this.tracePort();
  });
  listen(svg, 'dblclick', onDoubleClick.bind(this));
  listen(svg, 'contextmenu', onContextMenu.bind(this));
  listen(svg, 'dragover', event => { if (this.draggedItem) event.preventDefault(); });
  listen(svg, 'drop', onDrop.bind(this));
  // passive listeners cannot keep the page from scrolling
  listen(svg, 'wheel', onMouseWheel.bind(this), { passive: false });
  listen(document, 'keydown', onKeyDown.bind(this));
  listen(document, 'mousedown', event => {
    this.isActive = (svg.closest('.wirer-editor') ?? svg.closest('.wirer') ?? svg).contains(event.target);
  }, { capture: true });
  listen(document, 'mouseup', event => {
    if (this.isState('attaching') && !svg.contains(event.target)) this.discardWire();
  });
  listen(document, 'copy', onCopy.bind(this));
  listen(document, 'cut', onCopy.bind(this));
  listen(document, 'paste', onPaste.bind(this));
  // nodes change their width with the font, and wires follow their ports
  if (document.fonts) listen(document.fonts, 'loadingdone', () => this.throttleUpdate());

  return () => removers.forEach(remove => remove());
}

function onMouseDown (this: Render, event: MouseEvent) {
  console.debug(`Render - mouseDown - inIframe: ${inIframe()}`);
  // the right button opens menus
  if (event.button === 2) return null;
  normalizeEvent(event);
  const { selection } = this;
  this.lastSelected = null;

  let target = event.target as TargetElement;
  const mouse = event;
  const isAdding = event.shiftKey || event.ctrlKey || event.metaKey;

  if (target.type === 'container' && event.shiftKey) {
    startMarquee.call(this, event, selection);
    return null;
  }

  if (target.type === 'container') {
    this.dragging = target;
    const { x, y } = _p.divide(mouse, this.zoom);
    // save first click event position
    this._aux.mouseDown = { x, y, offset: { ...this.offset } };
    this.lastSelected = null;
    this.throttleUpdate();
    return null;
  }

  if (target.classList.value.includes('leader-line')) {
    target = getParentSvg(target);
  }

  if (target.type === 'wire') {
    console.debug('Wire selected:', target.wrapper, 'Triggered by: ', target);
    this.lastSelected = target.wrapper;
    this.throttleUpdate();
    return null;
  }

  if (target.type === 'port') {
    this.startAttach(target);

    const { wire } = this._aux;
    const SVGbox = this._svg.getBoundingClientRect();
    const vMouse = _p.subtract(mouse, [SVGbox.left, SVGbox.top]);
    wire.addControlPoints(vMouse);
    this.throttleUpdate();

    return true;
  }

  const captureList = ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'];
  const shouldCapture = tagName => !captureList.includes(tagName);
  const parentSvg = getParentSvg(target);
  const isNode = shouldCapture(target.tagName) && parentSvg && parentSvg.type == 'node';

  if (isNode) {
    if (this.disableDragging)
      return true;

    const node = parentSvg;
    console.debug('Node selected:', node, 'Triggered by: ', target);
    const wrapper = node.wrapper;
    if (isAdding && selection.includes(wrapper)) {
      this.select(selection.filter(other => other !== wrapper));
      return;
    }
    // a selected node takes the others along
    this.select(isAdding || selection.includes(wrapper) ? [...selection.filter(other => other !== wrapper), wrapper] : [wrapper]);
    this.dragging = node;
    const SVGbox = wrapper._svg.getBoundingClientRect();
    const mouse = _p.divide(event, this.zoom);
    const offset = _p.subtract(mouse, [SVGbox.left, SVGbox.top]);
    this._aux.mouseDown = {
      nodes: new Map(this.selection.map(node => [node, _p.cast(node)])),
      barePos: _p.cast(event),
      mouse,
      x: offset.x - wrapper.x,
      y: offset.y - wrapper.y,
    };
    this.bringToFront(wrapper);
    this.throttleUpdate();
  }
}

function startMarquee (this: Render, event: MouseEvent, selection: Node[]) {
  const from = this.toLocal(event);
  const update = (event: MouseEvent) => {
    this.marquee = { from, to: this.toLocal(event) };
    const inside = this.getNodesInside(this.marquee);
    this.select([...selection.filter(node => !inside.includes(node)), ...inside]);
  };
  this.select(selection);
  // the mouse can be released outside of the canvas
  window.addEventListener('mousemove', update);
  window.addEventListener('mouseup', () => {
    window.removeEventListener('mousemove', update);
    this.marquee = null;
    this.throttleUpdate();
  }, { once: true });
}

function onMouseUp (this: Render, event: MouseEvent) {
  let target = event.target as TargetElement;

  if (this.dragging?.type === 'node') {
    const node = this.dragging.wrapper as Node;
    const { x, y } = this._aux.mouseDown.nodes.get(node);
    if (node.x !== x || node.y !== y) this.config.wrapper.notify('flow');
    else if (!event.shiftKey && !event.ctrlKey && !event.metaKey) this.select([node]);
  }
  this.dragging = null;

  if (this.isState('attaching')) {
    if (target.type === 'port') {
      this.endAttach(target);
    } else {
      const { wire, moved } = this._aux;
      const [from] = wire.getControlPoints() as Port[];
      this.setState(null);
      if (moved) {
        if (target.type === 'container') this.removeWire(moved);
        this.discardWire();
      } else if (this.openPicker && target.type === 'container' && from.available) {
        // the wire stays visible until the picker closes
        this.openPicker({ ...this.toLocal(event), from });
      } else {
        this.discardWire();
      }
    }
    this.throttleUpdate();
  }
}

function onContextMenu (this: Render, event: MouseEvent) {
  const { type, wrapper: port } = event.target as any;
  if (type !== 'port' || port.type !== 'data' || port.direction !== 'out' || port.isAdder || !this.openPicker) return;
  event.preventDefault();
  this.openPicker({ ...this.toLocal(event), naming: port });
}

function onDrop (this: Render, event: DragEvent) {
  if (!this.draggedItem) return;
  event.preventDefault();
  this.config.wrapper.add(this.draggedItem, this.toCanvas(this.toLocal(event)));
  this.draggedItem = null;
}

function onDoubleClick (this: Render, event: MouseEvent) {
  const target = event.target as TargetElement;
  if (target.type === 'container') {
    this.openPicker?.(this.toLocal(event));
    return;
  }
  const node = getParentSvg(target)?.wrapper;
  if (!(node instanceof Node) || node._refNode !== CALL || target.closest('input, select, button')) return;
  node.wirer.open(node.inputs.function, node);
}

function onMouseMove (this: Render, event: MouseEvent) {
  normalizeEvent(event);

  const { dragging, zoom } = this;
  this.pointer = this.toLocal(event);
  const mouse = event;

  if (this.isState('attaching')) {
    const { wire } = this._aux;
    const SVGbox = this._svg.getBoundingClientRect();

    if (this.internalRender) {
      const [from] = wire.getControlPoints() as Port[];
      const { type, wrapper: port } = event.target as any;
      const isFitting = type === 'port' && canWire(this.config.wrapper, from, port, this._aux.moved);
      wire.setTarget(isFitting ? port : _p.subtract(mouse, [SVGbox.left, SVGbox.top]));
      this.throttleUpdate();
    } else {
      const vMouse =_p.subtract(mouse, [SVGbox.left, SVGbox.top]);

      if (wire._el && wire._el['leaderLine']) {
        wire.setTarget(vMouse);
      }

      this.throttleUpdate();
    }

    return true;
  }

  if (dragging && dragging.type == 'container') {
    const firstState = this._aux.mouseDown;
    this.offset = _p.add(firstState.offset, _p.subtract(_p.divide(event, zoom), firstState));
    console.debug('Updating offset', this.offset);
    this.throttleUpdate();
    return true;
  }

  if (dragging && dragging.wrapper instanceof Node) {
    const { nodes, barePos } = this._aux.mouseDown;
    const distance = _p.divide(_p.subtract(event, barePos), zoom);
    nodes.forEach((start, node) => Object.assign(node, _p.add(start, distance)));

    this.throttleUpdate();
    return true;
  }
}

const zoomVelocity = 0.05;
function onMouseWheel (this: Render, event: WheelEvent) {
  event.preventDefault();
  if (this.disableZoom && this.dragging) return;
  this.setZoom(this.zoom - zoomVelocity * Math.sign(event.deltaY), this.toLocal(event));
}

const isTyping = ({ target }: Event) => !!(target as Element).closest?.('input, select, textarea');

function onCopy (this: Render, event: ClipboardEvent) {
  if (!this.isActive || !this.selection.length || isTyping(event)) return;
  const { wrapper } = this.config;
  event.clipboardData.setData('text/plain', JSON.stringify(wrapper.copyNodes()));
  event.preventDefault();
  if (event.type === 'cut') wrapper.removeNodes(this.selection);
}

function onPaste (this: Render, event: ClipboardEvent) {
  if (!this.isActive || isTyping(event)) return;
  const text = event.clipboardData.getData('text/plain');
  // anything can be in the clipboard
  if (!text.includes('"fluxgram"')) return;
  event.preventDefault();
  try {
    const position = this.pointer ? this.toCanvas(this.pointer) : this.getCenterPoint();
    this.config.wrapper.pasteNodes(JSON.parse(text), position);
  } catch (error) {
    console.warn('The clipboard has no flow that can be pasted here.', error);
  }
}

function onKeyDown (this: Render, event: KeyboardEvent) {
  if (event.key === 'Escape' && this.isState('attaching')) {
    this.discardWire();
    return;
  }
  if (isTyping(event)) return;

  const { wrapper } = this.config;
  const { history } = wrapper.root;
  const key = event.key?.toLowerCase();
  const isShortcut = (event.ctrlKey || event.metaKey) && !event.altKey;
  if (isShortcut && this.isActive && key === 'a') {
    event.preventDefault();
    this.select([...wrapper.nodes]);
    return;
  }
  if (isShortcut && this.isActive && key === 'd' && this.selection.length) {
    event.preventDefault();
    wrapper.pasteNodes(wrapper.copyNodes());
    return;
  }
  // without an editor there is no way to open it
  if (isShortcut && this.isActive && key === 'g' && this.selection.length && wrapper.canOpen) {
    event.preventDefault();
    wrapper.groupSelection();
    return;
  }
  if (isShortcut && ['z', 'y'].includes(key)) {
    // a wire or node held by the mouse could be gone afterwards
    if (history !== History.latest || this.dragging || this._aux.wire) return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) history.redo();
    else history.undo();
    return;
  }

  if (event.keyCode === 46 || event.code === 'Delete') {
    console.debug('Keydown - deleting', this.lastSelected);

    // @TODO should remove from state (node, wire, port)
    if (this.selection.length) {
      wrapper.removeNodes(this.selection);
      // avoid forceUpdate and renew wrapper.nodes array instead
      this.forceUpdate();
    }
    if (this.lastSelected instanceof BaseWire) {
      this.removeWire(this.lastSelected);
      this.forceUpdate();
    }
  }
}