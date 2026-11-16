import React from 'react';
import _sortBy from 'lodash/sortBy';
import _throttle from 'lodash/throttle';

import BaseWire from './BaseWire';
import Node from './Node';
import Wirer from './Wirer';
import Wire from './Wire';
import { registerEvents } from './eventHandlers'
import { _p } from './utils/points';
import { Offset, Position, TargetElement, TargetWrappers, Zoom } from './types';
import type { ThemeStyles } from './react/themeStyles';
import type Port from './Port';
import History from './History';
import { canWire } from './addable';
import type { Addable } from './addable';
import type { SearchItem } from './react/components/SearchList';

const defaultConfig = { width: 800, height: 600 };
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const FIT_MARGIN = 40;
export type Config = typeof defaultConfig & { wrapper: Wirer };

type MouseDownContext = Position & { offset?: Offset; nodes?: Map<Node, Position>; barePos?: Position; mouse?: Position; };
type TemporaryContext = {
  wire?: BaseWire;
  /** Hidden while `wire` stands in for it, and only replaced by a drop. */
  moved?: BaseWire;
  mouseDown?: MouseDownContext;
};

/** Without `items` the picker offers nodes to add. The position is in pixels of the svg. */
export type PickerRequest = Position & {
  from?: Port;
  items?: SearchItem[];
  label?: string;
  onPick?: (id: string) => void;
  onClose?: () => void;
  /** Asks for a name for this output instead of showing a list. */
  naming?: Port;
};

// TODO:
// change id argument approach, use 'element' from config
// move reactDom outside
export default class Render {
  _svg: SVGElement & { type?: string };
  zoom: Zoom = 1;
  offset: Offset = { x: 0, y: 0 };
  disableZoom = false;
  disableDragging = false;
  internalRender = true;
  gridSize = 20;
  gridColor?: string;
  backgroundColor?: string;
  config: Config;
  /** Every selected node, the last one also being `lastSelected`. */
  selection: Node[] = [];
  private _lastSelected?: TargetWrappers;
  /** Set until the canvas is first shown. */
  shouldFit = false;
  /** Why the selection could not become a function. */
  selectionProblem?: string;
  /** The area being selected, in pixels of the svg. */
  marquee?: { from: Position, to: Position };
  /** Where the mouse is over the canvas, in pixels of the svg. */
  pointer?: Position;
  /** Whether the last click was here, shortcuts depend on it. */
  isActive = false;
  dragging?: TargetElement;
  _state: null | string;
  _wires: BaseWire[];
  _aux: TemporaryContext;
  react?: React.Component;
  themeStyles: ThemeStyles = {};
  /** What is being dragged from a panel to the canvas. */
  draggedItem?: Addable;
  private stack = new WeakMap<Node, number>();
  private stackTop = 0;
  private removeEvents?: () => void;
  private traced: Element[] = [];
  /** Set by QuickAdd while it is mounted. Closes the picker when there is no request. */
  openPicker?: (request: PickerRequest | null) => void;

  constructor (config: Config) {
    this.config = { ...defaultConfig, ...config };
    this._aux = {};
    this._state = null;
    this._wires = [];
    this.lastSelected = null;
    this.dragging = null;

    // this._p = _p;

    return this;
  }

  get lastSelected () {
    return this._lastSelected;
  }

  /** Selects only this. */
  set lastSelected (target: TargetWrappers | null) {
    this._lastSelected = target;
    this.selectionProblem = undefined;
    this.selection = target instanceof Node ? [target] : [];
    this.config.wrapper.notify('selection');
  }

  select (nodes: Node[]) {
    this.lastSelected = nodes[nodes.length - 1] ?? null;
    this.selection = nodes;
    this.config.wrapper.notify('selection');
    this.throttleUpdate();
  }

  /** The nodes that an area touches, in pixels of the svg. */
  getNodesInside ({ from, to }: { from: Position, to: Position }) {
    const [start, end] = [from, to].map(point => this.toCanvas(point));
    const [left, right] = [start.x, end.x].sort((a, b) => a - b);
    const [top, bottom] = [start.y, end.y].sort((a, b) => a - b);
    return this.config.wrapper.nodes.filter(({ x, y, cfg }) =>
      x < right && x + cfg.width > left && y < bottom && y + cfg.height > top);
  }

  get selectedWire() { 
    return this.lastSelected instanceof BaseWire ? this.lastSelected : null;
  }

  bringToFront (node: Node) {
    this.stack.set(node, ++this.stackTop);
    this.throttleUpdate();
  }

  /** The nodes as they are drawn, the last one on top. Their own order is saved with the flow. */
  getStack () {
    const getLevel = (node: Node) => this.stack.get(node) ?? 0;
    return [...this.config.wrapper.nodes].sort((a, b) => getLevel(a) - getLevel(b));
  }

  /** The wire being drawn by the mouse. */
  get looseWire () {
    return this._aux.wire;
  }

  getConnections () {
    const { wire, moved } = this._aux;
    const connections = this._wires.filter(wire => wire !== moved);

    // float connection
    if (wire)
      connections.push(wire);

    return connections
  }

  registerEvents () {
    this.removeEvents = registerEvents.call(this);
  }

  loadContainer (svg: SVGElement) {
    const { width, height } = this.config;
    this._svg = svg;
    this._svg.type = 'container';
    this.matchViewBox();
    this.setCanvasSize({ width, height });
    this.registerEvents();
    const { root } = this.config.wrapper;
    root.history ??= new History(root);
  }

  /** The canvas can be loaded again later, with everything in it. */
  unloadContainer () {
    this.removeEvents?.();
    this.react = null;
    this.dragging = null;
    this.pointer = null;
    this.isActive = false;
    this.setState(null);
    this._aux.wire = null;
    this._aux.moved = null;
  }

  resize ({ width, height }: { width: number, height: number }) {
    this.config = { ...this.config, width, height };
    this.setCanvasSize({ width, height });
    this.forceUpdate();
  }

  matchViewBox() {
    const { width, height } = this._svg.getBoundingClientRect();
    this._svg.setAttribute('viewBox', `0, 0, ${width} ${height}`);
  }

  setCanvasSize({ width, height }) {
    this._svg.style.width = width;
    this._svg.style.height = height;
    this._svg.setAttribute('width', width);
    this._svg.setAttribute('height', height);
    this._svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  addElement (el) {
    this._svg.appendChild(el);
  }

  removeElement (el) {
    if (this._svg.contains(el))
      this._svg.removeChild(el);
  }

  startDrag (port) {
    this.setState('dragging');
    // this._aux['wire'] = wire;
    // this.addElement(wire._el);
  }

  /** Draws a wire from this port. Without room for one, it takes that end of the wire that is there. */
  startAttach (target) {
    const port: Port = target.wrapper;
    const moved = port.available ? null : this._wires.find(wire => wire.getPorts().includes(port));
    const from = moved?.getPorts().find(other => other !== port) ?? port;
    const wire = new Wire({ controlPoints: [from], render: this });
    wire._inverted = from.direction === 'in';
    this.tracePort();
    this._aux.moved = moved;
    this.setState('attaching');
    this.blockPorts(from);
    this._aux['wire'] = wire;

    if (this.internalRender) {
      // this.addElement(wire._el);
    }
  }

  endAttach (port) {
    if (this.isState('attaching')) {
      this.setState(null);
      const { wire, moved } = this._aux;
      this._aux.wire = null;
      this._aux.moved = null;
      if (moved?.getPorts().includes(port.wrapper)) return;
      wire.setTarget(port.wrapper);
      const [from] = wire.getPorts();
      const { wrapper } = this.config;
      const canAttach = canWire(wrapper, from, port.wrapper, moved);
      if (canAttach && moved) this.removeWire(moved);
      const success = canAttach
        && this.sealOrDiscard(wrapper.resolvePort(from, port.wrapper), wrapper.resolvePort(port.wrapper, from));
      console.debug('Adding Wire - success', success, wire);

      if (!success && this.internalRender) {
        // this.removeElement(wire._el);
      }
    }
  }

  /** Fades the ports that a wire from this one cannot go to. */
  blockPorts (from?: Port) {
    const { wrapper } = this.config;
    // set on the elements, nodes do not render while a wire is drawn
    wrapper.nodes.flatMap(node => [...Object.values(node._ports).flat(), ...node.adder ? [node.adder] : []]).forEach(port => {
      port._el?.toggleAttribute('data-blocked', Boolean(from) && port !== from && !canWire(wrapper, from, port, this._aux.moved));
    });
  }

  /** Marks the wires of this port and the ports at their other end. */
  tracePort (port?: Port) {
    this.traced.forEach(element => element.removeAttribute('data-traced'));
    const wires = port ? this._wires.filter(wire => wire.getPorts().includes(port)) : [];
    this.traced = wires.flatMap(wire => [wire, ...wire.getPorts()]).map(({ _el }) => _el).filter(Boolean);
    // set on the elements, so moving the mouse renders nothing
    this.traced.forEach(element => element.setAttribute('data-traced', ''));
  }

  /** Stops drawing. A wire that was being moved goes back to its place. */
  discardWire () {
    if (this.isState('attaching')) this.setState(null);
    this._aux.wire = null;
    this._aux.moved = null;
    this.throttleUpdate();
  }

  addWire (wire) {
    if (!wire.seal()) {
      return false;
    }

    wire.render(this.offset, this.zoom);
    this._wires = [...this._wires, wire];
    this.forceUpdate();
    return true;
  }

  removeWire (wire: BaseWire) {
    const index = this._wires.indexOf(wire);
    if (index == -1) return null;
    const removed = this._wires.splice(index, 1)[0];
    removed.delete();
    return removed;
  }

  getGridStyle () {
    const { offset, zoom, gridSize, gridColor = 'var(--wirer-grid)', backgroundColor } = this;
    const zOffset = _p.multiply(offset, zoom);
    const zGridSize = gridSize * zoom;
    const lineWidth = `${parseInt(_p.clamp(1, 1 * zoom, 10).toString())}px`;

    return {
      backgroundColor,
      backgroundPositionX: `${zOffset.x}px`,
      backgroundPositionY: `${zOffset.y}px`,
      backgroundSize: `${zGridSize}px ${zGridSize}px`,
      backgroundImage: `linear-gradient(to right, ${gridColor} ${lineWidth}, transparent ${lineWidth}), linear-gradient(to bottom, ${gridColor} ${lineWidth}, transparent ${lineWidth})`,
    };
  }

  sealOrDiscard (...ports) {
    // the output comes first, whichever end was drawn from
    const wire = new Wire({ controlPoints: _sortBy(ports, port => port.direction === 'in'), render: this });

    if (this.addWire(wire))
      return wire;

    this.forceUpdate();

    return null;
  }

  setState (state) {
    if (this.isState('attaching')) this.blockPorts();
    return this._state = state;
  }

  isState (state) {
    return this._state === state;
  }

  getCanvasSize () {
    const { width, height } = this.config;
    return _p.multiply([width, height], 1);
  }

  /** Position inside the svg, in pixels. */
  toLocal ({ clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>): Position {
    const { left, top } = this._svg.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }

  toCanvas (point: Position): Position {
    return _p.subtract(_p.divide(point, this.zoom), this.offset);
  }

  getCenterPoint () {
    const vOffset = _p.multiply(this.offset, this.zoom);
    const vCanvasSize = _p.multiply(this.getCanvasSize(), 1);
    const value = _p.subtract(
      _p.divide(vCanvasSize, 2),
      vOffset,
    );
    return _p.divide(value, this.zoom);
  }

  setCenterPoint (point) {
    const vPoint = _p.multiply(point, -1 * this.zoom);
    const vCanvasSize = _p.multiply(this.getCanvasSize(), 1);
    this.offset = _p.add(
      _p.divide(vCanvasSize, 2),
      vPoint,
    );
    this.offset = _p.divide(this.offset, this.zoom);
    this.forceUpdate();
  }

  forceUpdate () {
    if (this.react)
      this.react.forceUpdate();
  }

  throttleUpdate = _throttle(this.forceUpdate, 1)

  /** The anchor, in pixels of the svg, is the point that stays in place. */
  setZoom (value: number, anchor: Position = _p.divide(this.getCanvasSize(), 2)) {
    const point = this.toCanvas(anchor);
    this.zoom = _p.clamp(MIN_ZOOM, Number(value), MAX_ZOOM);
    this.offset = _p.subtract(_p.divide(anchor, this.zoom), point);
    this.config.wrapper.notify('zoom');
    this.forceUpdate();
  }

  /** Brings every node into view, without zooming in. */
  fit () {
    const { nodes } = this.config.wrapper;
    if (!nodes.length) return;
    const start = { x: Math.min(...nodes.map(({ x }) => x)), y: Math.min(...nodes.map(({ y }) => y)) };
    const end = {
      x: Math.max(...nodes.map(({ x, cfg }) => x + cfg.width)),
      y: Math.max(...nodes.map(({ y, cfg }) => y + cfg.height)),
    };
    const { x: width, y: height } = _p.subtract(this.getCanvasSize(), 2 * FIT_MARGIN);
    this.setZoom(Math.min(width / (end.x - start.x), height / (end.y - start.y), 1));
    this.setCenterPoint(_p.divide(_p.add(start, end), 2));
  }

  setOffset (point) {
    this.offset = point;
    this.forceUpdate();
  }
}
