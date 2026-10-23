import _get from 'lodash/get';
import _isNil from 'lodash/isNil';
import _find from 'lodash/find';

import Node, { NodeConfig } from './Node';
import Render from './Render';
import BaseWire from './BaseWire';
import standardNodes from './nodes/standard';
import libraryNodes, { Catalog, Library } from './nodes/library';
import domCatalog from './nodes/catalogs/dom.json';
// import nodeJsNodes from './nodes/nodejs';
import behaviorRunner, { runFrom } from './behaviorRunner';
import Scope from './Scope';
import { toJSON } from './jsonLoader';
import { Addable, findPort, listAddable } from './addable';
import type Port from './Port';
import { Position } from './types';
import { _p } from './utils/points';

type NodeRefs = Record<string, NodeConfig>;

export default class Wirer {
  static _refNodes: NodeRefs;
  static _libraries: Record<string, Library> = { dom: { catalog: domCatalog } };
  nodeRefs: NodeRefs;
  libraries: Record<string, Library> = {};
  scope?: Scope;
  _uid: number;
  _objects: Node[];
  _wires: BaseWire[];
  render: Render;

  constructor({ width, height } = { width: 800, height: 600 }) {
    this._uid = 0;
    this.nodeRefs = {};
    this._objects = [];
    this._wires = [];

    this.render = new Render({ width, height, wrapper: this });
    this.clearCanvas();

    return this;
  }

  get nodes() {
    return this._objects;
  }

  addNodes(nodes: Node[]) {
    for (let node of nodes) {
      // TODO: use uuid4
      // loaded nodes bring their own ids
      while (node._id == null || (this.getNode(node._id) && this.getNode(node._id) !== node))
        node._id = (this._uid++).toString();
      // this._objects = [...this._objects, node];
      node.wirer = this;
      this._objects.push(node);
      node.setup();
    }

    if (this.render.react)
      this.render.react.forceUpdate();
  }

  addNode(node: Node) {
    this.addNodes([node]);
  }

  removeNode(node: Node, update?: boolean) {
    let index = this._objects.indexOf(node);

    if (index == -1) return;

    for (let wire of [...node.wires]) {
      this.render.removeWire(wire);
    }

    if (update) {
      const removed = this._objects.splice(index, 1)[0];
      this.render.throttleUpdate();
      return removed;
    }
  }

  addStartNode () {
    const startNode = this.createNode('start');
    startNode.x = 30; startNode.y = 30;
    startNode.behavior = () => 0;
    this.addNode(startNode);
  }

  clearCanvas (start = true) {
    this._objects.forEach(node => this.removeNode(node, false));
    this._objects = [];
    this._wires = [];

    if (start)
      this.addStartNode();

    this.render.forceUpdate();
  }

  static _formatNodeRef (name, cfg) {
    // TODO(ja0n); split behavior to a middleware architecture
    const behavior = typeof(cfg.behavior) !== 'function'
      ? new Function('getNode', cfg.behavior)
      : cfg.behavior;

    return {
      ...cfg,
      id: name,
      behavior,
    };
  }

  registerNode(name, cfg) {
    this.nodeRefs[name] = Wirer._formatNodeRef(name, cfg);
  }

  static registerNode(name, cfg) {
    this._refNodes[name] = this._formatNodeRef(name, cfg);
  }

  /**
   * `root` is the imported module. Register before loading flows that use it.
   */
  registerLibrary (name: string, catalog: Catalog, root?: any) {
    this.libraries[name] = { catalog, root };
  }

  static registerLibrary (name: string, catalog: Catalog, root?: any) {
    this._libraries[name] = { catalog, root };
  }

  getLibraries (): Record<string, Library> {
    return { ...Wirer._libraries, ...this.libraries };
  }

  getNodeRefs (): NodeRefs {
    return { ...Wirer._refNodes, ...this.nodeRefs };
  }

  getNodeRef (name) {
    return this.nodeRefs[name] || Wirer._refNodes[name];
  }

  createNode(name, data?: NodeConfig) {
    const nodeRef = this.getNodeRef(name);

    if (!nodeRef)
      throw `Node '${name}' not registered`;

    return new Node({
      ...nodeRef,
      ...data,
      inputs: Object.assign({}, nodeRef.inputs, data?.inputs)
    });
  }

  listAddable (from?: Port) {
    return listAddable(this, from);
  }

  /** Adds an item of `listAddable`. With `from`, it arrives connected and its port lands on the point. */
  add ({ refNode, inputs }: Pick<Addable, 'refNode' | 'inputs'>, { x, y }: Position, from?: Port) {
    const node = this.createNode(refNode, { x, y, inputs });
    this.addNode(node);
    const port = from && findPort(this, from, node._ports);
    if (port) this.render.sealOrDiscard(...(from.direction === 'out' ? [from, port] : [port, from]));

    // ports can only be measured once React has mounted them
    setTimeout(() => {
      if (port?._el) Object.assign(node, _p.subtract(node, _p.divide(port, this.render.zoom)));
      this.render.forceUpdate();
    });
    return node;
  }

  /** The place closest to the centre of the view where a new node covers no other. */
  getFreeSpot (): Position {
    const size = { x: 200, y: 120 };
    const step = 40;
    const center = _p.subtract(this.render.getCenterPoint(), _p.divide(size, 2));
    const isFree = ({ x, y }) => this.nodes.every(({ x: left, y: top, cfg }) =>
      x + size.x < left || left + cfg.width < x || y + size.y < top || top + cfg.height < y);

    const view = _p.divide(this.render.getCanvasSize(), 2 * this.render.zoom);
    const columns = Math.floor((view.x - size.x / 2) / step);
    const rows = Math.floor((view.y - size.y / 2) / step);
    const spots: Position[] = [];
    for (let column = -columns; column <= columns; column++) {
      for (let row = -rows; row <= rows; row++) spots.push({ x: column * step, y: row * step });
    }
    const spot = spots
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
      .map(offset => _p.add(center, offset))
      .find(isFree);
    return spot ?? center;
  }

  static createNode(name, data = {}) {
    const cfg = this._refNodes[name];

    if (!cfg)
      throw "Node not registered";

    return new Node({ ...cfg, ...data });
  }

  getNode (id: string) {
    if (_isNil(id))
      return null;
    return this._objects.find(node => node._id == id);
  }

  loadPorts (nodey: Node, ports, [from, to]) {
    ports.forEach((port, index) => {
      for (let conn of port) {
        // TODO: Fix 'node' and 'nodeId' difference
        // TODO: sealOrDiscard should be defined here
        try {
          const nodey2 = this.getNode(conn.node || conn.nodeId);
          const cps = [
            nodey._ports[from][index],
            nodey2._ports[to][conn.id],
          ];
          if (!this.render.sealOrDiscard(...cps)) throw new Error('Ports are not compatible');
        } catch (error) {
          console.warn(`Failed to load connection from ${nodey} to node ${conn.nodeId}`, error);
        }
      }
    });
  }

  toJSON () {
    // FIXME: export both internal _refNodes and instance nodeRefs
    return toJSON(this._objects, Wirer._refNodes);
  }

  loadJSON (data) {
    this.clearCanvas(false);

    for (let node of data) {
      const { refNode, inputs, x, y, value, id } = node;
      const instance = this.createNode(refNode, { inputs });
      instance._id = id;
      instance.x = x;
      instance.y = y;
      // instance.value = value;
      this.addNode(instance);
    }

    // loop again to load wires
    for (let node of data) {
      const instance = this.getNode(node.id);
      this.loadPorts(instance, node.ports.out, ['out', 'in']);
      this.loadPorts(instance, node.ports.flow_out, ['flow_out', 'flow_in']);
    }

    // wires need mounted ports, which React may only do after this returns
    setTimeout(() => this.render.forceUpdate());
  }

  reload () {
    const flow = this.toJSON().fluxgram;
    this.loadJSON(flow);
  }

  /** Stops the current run, callbacks included, and disposes the objects it created */
  reset () {
    this.scope?.cancel();
    this.scope = null;
  }

  runFrom (node: Node, context: Record<any, any> & { scope: Scope }) {
    return runFrom(this, node, context);
  }

  async run (context?) {
    this.reset();
    this.scope = new Scope();
    const runner = behaviorRunner(this, context, this.scope)
    let result = await runner.next();

    while (!result.done) {
      result = await runner.next();
    }

    return result.value;
  }

  __compile () {
    // TODO(ja0n): a fancy method name huh
  }
}

// TODO: load nodejs nodes dinamically
Wirer._refNodes = {
   ...standardNodes,
  //  ...nodeJsNodes,
   ...libraryNodes,
};
