import React from 'react';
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
export type Config = typeof defaultConfig & { wrapper: Wirer };

type MouseDownContext = Position & { offset?: Offset; nodes?: Map<Node, Position>; barePos?: Position; mouse?: Position; };
type TemporaryContext = { wire?: BaseWire; lastZoomTime?: number; mouseDown?: MouseDownContext; };

/** Without `items` the picker offers nodes to add. The position is in pixels of the svg. */
export type PickerRequest = Position & {
  from?: Port;
  items?: SearchItem[];
  label?: string;
  onPick?: (id: string) => void;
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
  /** Set by QuickAdd while it is mounted. */
  openPicker?: (request: PickerRequest) => void;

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
    this.selection = target instanceof Node ? [target] : [];
  }

  select (nodes: Node[]) {
    this.lastSelected = nodes[nodes.length - 1] ?? null;
    this.selection = nodes;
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

  getConnections () {
    const connections = [...this._wires];
    const { wire } = this._aux;

    // float connection
    if (wire)
      connections.push(wire);

    return connections
  }

  registerEvents () {
    registerEvents.call(this);
  }

  loadContainer (svg: SVGElement) {
    const { width, height } = this.config;
    this._svg = svg;
    this._svg.type = 'container';
    this.matchViewBox();
    this.setCanvasSize({ width, height });
    this.registerEvents();
    this.config.wrapper.history = new History(this.config.wrapper);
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

  startAttach (port) {
    const controlPoints = [port.wrapper];
    const wire = new Wire({ controlPoints, render: this });
    wire._inverted = port.wrapper.direction === 'in';
    this.setState('attaching');
    this.blockPorts(port.wrapper);
    this._aux['wire'] = wire;

    if (this.internalRender) {
      // this.addElement(wire._el);
    }
  }

  endAttach (port) {
    if (this.isState('attaching')) {
      this.setState(null);
      const { wire } = this._aux;
      this._aux['wire'] = null;
      wire.setTarget(port.wrapper);
      const [from] = wire.getPorts();
      const success = canWire(this.config.wrapper, from, port.wrapper) && this.addWire(wire);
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
    wrapper.nodes.flatMap(node => Object.values(node._ports).flat()).forEach(port => {
      port._el?.toggleAttribute('data-blocked', Boolean(from) && port !== from && !canWire(wrapper, from, port));
    });
  }

  discardWire () {
    this._aux.wire = null;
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

  sealOrDiscard (...controlPoints) {
    const wire = new Wire({ controlPoints, render: this });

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

  setZoom (value) {
    const cameraTarget = this.getCenterPoint();
    this.zoom = value;
    this.setCenterPoint(cameraTarget);
    this.forceUpdate();
  }

  setOffset (point) {
    this.offset = point;
    this.forceUpdate();
  }
}
