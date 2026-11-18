import _get from 'lodash/get';
import _isNil from 'lodash/isNil';
import _find from 'lodash/find';
import _cloneDeep from 'lodash/cloneDeep';
import _mapValues from 'lodash/mapValues';

import Node, { NodeConfig } from './Node';
import Render from './Render';
import BaseWire from './BaseWire';
import standardNodes from './nodes/standard';
import libraryNodes, { Catalog, Library } from './nodes/library';
import domCatalog from './nodes/catalogs/dom.json';
import ioNodes from './nodes/io';
import { runFrom } from './behaviorRunner';
import Scope from './Scope';
import History from './History';
import { toJSON } from './jsonLoader';
import arrange from './arrange';
import { Addable, findPort, listAddable, listVariables } from './addable';
import { makeFunction } from './makeFunction';
import type { Variable } from './variables';
import { getSource, listProblems } from './problems';
import variableNodes from './nodes/variables';
import functionNodes from './nodes/functions';
import { CALL, ENTRY, FunctionDefinition, FunctionSettings, listCalled, Param, RETURN, SavedFunction } from './functions';
import operationNodes from './nodes/operations';
import collectionNodes from './nodes/collections';
import loopNodes from './nodes/loops';
import type Port from './Port';
import { Position } from './types';
import { _p } from './utils/points';

const topics = ['variables', 'flow', 'history', 'selection', 'zoom', 'run', 'functions', 'view'] as const;
type Topic = typeof topics[number];
type NodeRefs = Record<string, NodeConfig>;
type Flow = { fluxgram: any[], variables?: Variable[], functions?: SavedFunction[] };
type FunctionChanges = Partial<Omit<FunctionSettings, 'inputs' | 'outputs'>> & { inputs?: Partial<Param>[], outputs?: Partial<Param>[] };

const PASTE_OFFSET = 30;

const createId = () => Math.random().toString(36).slice(2, 12);

const createParams = (params: Partial<Param>[], name: string): Param[] =>
  params.map(param => ({ id: createId(), types: ['unknown'], ...param, name: param.name?.trim() || name }));

function getFreeName (name: string, taken: string[]) {
  let free = name;
  for (let count = 2; taken.includes(free); count++) free = `${name} ${count}`;
  return free;
}

/** Renames the nodes that wires go to, and drops the wires to nodes without a name. */
function keepConnections <T extends { fluxgram: any[] }> (flow: T, rename: (id: string) => string | undefined): T {
  const renameAll = (connections: any[]) => connections
    .map(connection => ({ ...connection, nodeId: rename(connection.nodeId) }))
    .filter(({ nodeId }) => nodeId !== undefined);
  return {
    ...flow,
    fluxgram: flow.fluxgram.map(node => ({
      ...node,
      ports: _mapValues(node.ports, ports => ports.map(renameAll)),
    })),
  };
}

export default class Wirer {
  static _refNodes: NodeRefs;
  static _libraries: Record<string, Library> = { dom: { catalog: domCatalog } };
  nodeRefs: NodeRefs;
  libraries: Record<string, Library> = {};
  scope?: Scope;
  /** Set on the canvas of a function, what it shares is found there. */
  parent?: Wirer;
  /** Only on the main canvas. */
  functions: FunctionDefinition[] = [];
  /** The canvas an editor shows, only set on the main one. */
  shown: Wirer = this;
  /** The node that led to the shown function. */
  openedBy?: Node;
  /** Added by hand a moment ago, so its name is still to be typed. */
  unnamedId?: string;
  variables: Variable[] = [];
  /** Undo and redo, only once the canvas is on a page. */
  history?: History;
  /** Changes on every `restore`, for fields that keep their own text. */
  revision = 0;
  /** Also after the flow ended, if it used a library that may still be busy. */
  isRunning = false;
  private listeners = Object.fromEntries(topics.map(topic => [topic, new Set()])) as Record<Topic, Set<() => void>>;
  _uid: number;
  _objects: Node[];
  _wires: BaseWire[];
  render: Render;

  constructor({ width, height, parent }: { width?: number, height?: number, parent?: Wirer } = { width: 800, height: 600 }) {
    this.parent = parent;
    this._uid = 0;
    this.nodeRefs = {};
    this._objects = [];
    this._wires = [];

    this.render = new Render({ width, height, wrapper: this });
    this.clearCanvas(!parent);

    return this;
  }

  get root (): Wirer {
    return this.parent ?? this;
  }

  /** The function this canvas belongs to. */
  get definition () {
    return this.parent?.functions.find(({ canvas }) => canvas === this);
  }

  /** This one, and those of the functions if this is the main one. */
  getCanvases (): Wirer[] {
    return [this, ...this.functions.map(({ canvas }) => canvas)];
  }

  /** Whether there is an editor to show functions. */
  get canOpen () {
    return this.root.listeners.view.size > 0;
  }

  /** Shows a function, or the main flow without an id. */
  open (id?: string, node?: Node) {
    if (this.parent) return this.parent.open(id, node);
    const next = this.getFunction(id)?.canvas ?? this;
    const { shown } = this;
    if (next === shown) return;
    const { themeStyles, internalRender } = this.render;
    Object.assign(next.render, { themeStyles, internalRender, isActive: shown.render.isActive });
    if (next !== this) this.openedBy = node;
    this.shown = next;
    // nodes have no size before they are on the page
    if (!next.render._svg) next.render.shouldFit = true;
    this.notify('view');
  }

  get nodes() {
    return this._objects;
  }

  addNodes(nodes: Node[]) {
    for (let node of nodes) {
      // TODO: use uuid4
      // loaded nodes bring their own ids
      if (node._id == null || (this.getNode(node._id) && this.getNode(node._id) !== node))
        node._id = this.getFreeId();
      // this._objects = [...this._objects, node];
      node.wirer = this;
      this._objects.push(node);
      node.setup();
    }
    this.notify('flow');

    if (this.render.react)
      this.render.react.forceUpdate();
  }

  private getFreeId () {
    let id: string;
    do id = (this._uid++).toString(); while (this.getNode(id));
    return id;
  }

  addNode(node: Node) {
    this.addNodes([node]);
  }

  removeNode(node: Node, update?: boolean) {
    let index = this._objects.indexOf(node);

    if (index == -1) return;
    // a function cannot run without it
    if (update && node._refNode === ENTRY) return;

    for (let wire of [...node.wires]) {
      this.render.removeWire(wire);
    }

    if (update) {
      const removed = this._objects.splice(index, 1)[0];
      const { selection } = this.render;
      if (selection.includes(node)) this.render.select(selection.filter(other => other !== node));
      this.variables.filter(({ source }) => source?.nodeId === node._id)
        .forEach(({ id }) => this.removeVariable(id));
      this.notify('flow');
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
    this.variables = [];
    this.functions = [];
    this.open();
    this.render.lastSelected = null;
    this.notify('variables');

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
    this.root.nodeRefs[name] = Wirer._formatNodeRef(name, cfg);
  }

  static registerNode(name, cfg) {
    this._refNodes[name] = this._formatNodeRef(name, cfg);
  }

  /**
   * `root` is the imported module. Register before loading flows that use it.
   */
  registerLibrary (name: string, catalog: Catalog, root?: any) {
    this.root.libraries[name] = { catalog, root };
  }

  static registerLibrary (name: string, catalog: Catalog, root?: any) {
    this._libraries[name] = { catalog, root };
  }

  getLibraries (): Record<string, Library> {
    return { ...Wirer._libraries, ...this.root.libraries };
  }

  getNodeRefs (): NodeRefs {
    return { ...Wirer._refNodes, ...this.root.nodeRefs };
  }

  getNodeRef (name) {
    return this.root.nodeRefs[name] || Wirer._refNodes[name];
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
    if (refNode === CALL && !inputs?.function) {
      const { id } = this.addFunction();
      const node = this.add({ refNode, inputs: { function: id } }, { x, y }, from);
      this.root.unnamedId = id;
      this.open(id, node);
      return node;
    }
    const node = this.createNode(refNode, { x, y, inputs });
    this.addNode(node);
    const port = from && findPort(this, from, node._ports);
    if (port) {
      const source = this.resolvePort(from, port);
      this.render.sealOrDiscard(...(from.direction === 'out' ? [source, port] : [port, source]));
    }

    // ports can only be measured once React has mounted them
    setTimeout(() => {
      if (port?._el) {
        Object.assign(node, _p.subtract(node, _p.divide(port, this.render.zoom)));
        this.notify('flow');
      }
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

  /** Lines up the nodes from left to right, by their size on the screen. */
  arrange (nodes: Node[] = this.nodes) {
    arrange(nodes).forEach((place, node) => Object.assign(node, place));
    this.notify('flow');
    this.render.forceUpdate();
  }

  /** Calls the listener on changes, `flow` being nodes, wires and errors. Returns a function that stops it. */
  subscribe (listener: () => void, topic: Topic = 'variables') {
    this.listeners[topic].add(listener);
    return () => { this.listeners[topic].delete(listener); };
  }

  notify (topic: Topic) {
    this.listeners[topic].forEach(listener => listener());
    if (topic === 'flow' || topic === 'variables') this.parent?.notify(topic);
  }

  /** What keeps the flow from running, or stopped it the last time. */
  listProblems () {
    return listProblems(this.root);
  }

  /** Shows the message on the node that caused the error. */
  reportError (error: Error) {
    const source = getSource(error);
    source?.fail(error.message ?? String(error));
    (source?.wirer ?? this).render.throttleUpdate();
  }

  /** Selects the node and moves it to the centre. */
  showNode (node: Node) {
    const { render, definition } = node.wirer;
    this.open(definition?.id);
    render.lastSelected = node;
    render.setCenterPoint(_p.add(node, [node.cfg.width / 2, node.cfg.height / 2]));
  }

  getVariable (id: string) {
    return this.getVisibleVariables().find(variable => variable.id === id);
  }

  /** Its own, and the shared ones of the main flow. Named outputs can only be read where their node is. */
  getVisibleVariables (): Variable[] {
    const shared = this.parent?.variables.filter(({ source }) => !source) ?? [];
    return [...this.variables, ...shared];
  }

  ownsVariable (id: string) {
    return this.variables.some(variable => variable.id === id);
  }

  getVariableNodes (id: string) {
    return this.getCanvases().flatMap(({ nodes }) => nodes).filter(({ inputs }) => inputs.variable === id);
  }

  listVariables () {
    return listVariables(this);
  }

  private getFreeVariableName (name: string, id?: string) {
    return getFreeName(name, this.getVisibleVariables().filter(variable => variable.id !== id).map(({ name }) => name));
  }

  private setVariables (variables: Variable[], changedId: string) {
    this.variables = variables;
    this.getVariableNodes(changedId).forEach(node => node.setup());
    this.notify('variables');
    this.render.throttleUpdate();
  }

  addVariable ({ name = 'variable', ...data }: Partial<Variable> = {}) {
    // never reused, nodes of a deleted variable still hold its id
    const id = data.id ?? createId();
    const variable: Variable = { ...data, id, name: this.getFreeVariableName(name) };
    this.setVariables([...this.variables, variable], id);
    return variable;
  }

  updateVariable (id: string, changes: Partial<Omit<Variable, 'id'>>) {
    if (this.parent && !this.ownsVariable(id)) return this.parent.updateVariable(id, changes);
    this.setVariables(this.variables.map(variable => {
      if (variable.id !== id) return variable;
      const name = this.getFreeVariableName(changes.name?.trim() || variable.name, id);
      return { ...variable, ...changes, name };
    }), id);
  }

  removeVariable (id: string) {
    if (this.parent && !this.ownsVariable(id)) return this.parent.removeVariable(id);
    const { source } = this.getVariable(id) ?? {};
    this.setVariables(this.variables.filter(variable => variable.id !== id), id);
    this.redrawPorts(source?.nodeId);
  }

  getNamedOutput ({ node, id, type, direction }: Port) {
    if (type !== 'data' || direction !== 'out') return undefined;
    return this.variables.find(({ source }) => source?.nodeId === node._id && source.port === id);
  }

  /** Makes the output readable anywhere by name. Naming it again renames it. */
  nameOutput (port: Port, name: string) {
    const named = this.getNamedOutput(port);
    if (named) this.updateVariable(named.id, { name });
    const variable = named ?? this.addVariable({ name: name.trim() || port.label, source: { nodeId: port.node._id, port: port.id } });
    this.redrawPorts(port.node._id);
    return this.getVariable(variable.id);
  }

  private redrawPorts (nodeId: string) {
    const node = this.getNode(nodeId);
    if (node) node._ports = { ...node._ports };
  }

  /** The type of an output can change after it was named. */
  refreshNamedOutputs (node: Node) {
    const named = this.variables.filter(({ source }) => source?.nodeId === node._id);
    named.forEach(({ id }) => this.getVariableNodes(id).forEach(user => user.setup()));
    if (named.length) this.notify('variables');
  }

  getFunction (id: string): FunctionDefinition | undefined {
    return this.root.functions.find(definition => definition.id === id);
  }

  /** The nodes that call it, on every canvas. */
  getFunctionUses (id: string) {
    return this.root.getCanvases().flatMap(({ nodes }) => nodes)
      .filter(({ _refNode, inputs }) => _refNode === CALL && inputs.function === id);
  }

  private createFunction ({ id, name, isStep, inputs, outputs }: Omit<FunctionDefinition, 'canvas'>): FunctionDefinition {
    const { width, height } = this.render.config;
    return { id, name, isStep, inputs, outputs, canvas: new Wirer({ width, height, parent: this }) };
  }

  /** Updates the nodes that call these functions, and the halves inside them. */
  private setFunctions (functions: FunctionDefinition[], changedIds: string[]) {
    this.functions = functions;
    if (!this.getCanvases().includes(this.shown)) this.open();
    const halves = functions.filter(({ id }) => changedIds.includes(id))
      .flatMap(({ canvas }) => canvas.nodes.filter(({ _refNode }) => [ENTRY, RETURN].includes(_refNode)));
    [...halves, ...changedIds.flatMap(id => this.getFunctionUses(id))].forEach(node => {
      node.setup();
      node.wirer.render.throttleUpdate();
    });
    this.notify('functions');
    this.notify('flow');
  }

  private getFreeFunctionName (name: string, id?: string) {
    return getFreeName(name, this.functions.filter(definition => definition.id !== id).map(({ name }) => name));
  }

  /** Adds a function with its two halves, connected if it runs as a step. */
  addFunction ({ name, isStep = true, inputs = [], outputs = [] }: FunctionChanges = {}): FunctionDefinition {
    if (this.parent) return this.parent.addFunction({ name, isStep, inputs, outputs });
    const definition = this.createFunction({
      id: createId(),
      name: this.getFreeFunctionName(name?.trim() || 'function'),
      isStep,
      inputs: createParams(inputs, 'input'),
      outputs: createParams(outputs, 'output'),
    });
    this.setFunctions([...this.functions, definition], []);
    const { canvas } = definition;
    const [entry, end] = [canvas.createNode(ENTRY, { x: 30, y: 30 }), canvas.createNode(RETURN, { x: 400, y: 30 })];
    canvas.addNodes([entry, end]);
    if (isStep) canvas.render.sealOrDiscard(entry.getPort('flow_out', 0), end.getPort('flow_in', 0));
    return definition;
  }

  /** Changes it everywhere. Inputs and outputs with the same id keep their wires. */
  updateFunction (id: string, { inputs, outputs, ...changes }: FunctionChanges) {
    if (this.parent) return this.parent.updateFunction(id, { inputs, outputs, ...changes });
    this.setFunctions(this.functions.map(definition => definition.id !== id ? definition : {
      ...definition,
      ...changes,
      name: this.getFreeFunctionName(changes.name?.trim() || definition.name, id),
      inputs: inputs ? createParams(inputs, 'input') : definition.inputs,
      outputs: outputs ? createParams(outputs, 'output') : definition.outputs,
    }), [id]);
  }

  /** The nodes that call it stay, and say that it is gone. */
  removeFunction (id: string) {
    this.root.setFunctions(this.root.functions.filter(definition => definition.id !== id), [id]);
  }

  duplicateFunction (id: string): FunctionDefinition {
    const [saved] = this.root.saveFunctions([this.getFunction(id)]);
    const copy = { ...saved, id: createId(), name: this.root.getFreeFunctionName(saved.name) };
    // a function that calls itself becomes one that calls itself
    copy.fluxgram.forEach(({ inputs }) => { if (inputs.function === id) inputs.function = copy.id; });
    this.root.loadFunctions([copy]);
    return this.getFunction(copy.id);
  }

  /** Moves the nodes into a new function, and returns the node that calls it. Throws when that would change what they do. */
  makeFunction (nodes = this.render.selection): Node {
    const call = makeFunction(this, nodes);
    this.root.unnamedId = call.inputs.function;
    this.root.notify('functions');
    return call;
  }

  /** Like `makeFunction`, but shows the problem instead of throwing. */
  groupSelection () {
    try {
      this.makeFunction();
    } catch (error) {
      this.render.selectionProblem = error.message;
      this.notify('selection');
    }
  }

  /** The port itself, or a new input or output of the function if it is there to add one. */
  resolvePort (port: Port, other: Port): Port {
    if (!port.isAdder) return port;
    const { id, inputs, outputs } = this.definition;
    const param = {
      name: this.getNamedOutput(other)?.name ?? other.label,
      types: other.types ?? ['unknown'],
      dataType: other.dataType,
      optional: port.direction === 'out' && other.optional,
    };
    this.updateFunction(id, port.direction === 'out' ? { inputs: [...inputs, param] } : { outputs: [...outputs, param] });
    return port.node.getPorts(port.direction).slice(-1)[0];
  }

  private saveFunctions (functions: FunctionDefinition[]): SavedFunction[] {
    return _cloneDeep(functions.map(({ canvas, ...settings }) => ({ ...settings, ...toJSON(canvas.nodes, canvas.variables) })));
  }

  private loadFunctions (saved: SavedFunction[]) {
    // they can call each other, so all of them have to be known first
    this.setFunctions([...this.functions, ...saved.map(settings => this.createFunction(settings))], []);
    saved.forEach(({ id, fluxgram, variables }) => this.getFunction(id).canvas.restore({ fluxgram, variables }));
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
          if (cps[0].hasConnection(cps[1])) continue;
          if (!this.render.sealOrDiscard(...cps)) throw new Error('Ports are not compatible');
        } catch (error) {
          console.warn(`Failed to load connection from ${nodey} to node ${conn.nodeId}`, error);
        }
      }
    });
  }

  toJSON () {
    const flow = toJSON(this._objects, this.variables);
    return this.parent ? flow : { ...flow, functions: this.saveFunctions(this.functions) };
  }

  /** Takes what toJSON returns, or only its list of nodes. */
  loadJSON (flow) {
    this.clearCanvas(false);
    this.restore(Array.isArray(flow) ? { fluxgram: flow } : flow);
    this.history?.clear();
  }

  /** Makes the canvas match the flow. Nodes in both are kept, so a run using them goes on. */
  restore ({ fluxgram: data, variables = [], functions = [] }: Flow) {
    this.variables = variables.map(variable => ({ ...variable }));
    if (!this.parent) this.restoreFunctions(functions);
    const saved = new Map(data.map(node => [String(node.id), node]));
    // old files have numbers as ids
    const getSaved = (node: Node) => saved.get(String(node._id));
    this.nodes.filter(node => getSaved(node)?.refNode !== node._refNode)
      .forEach(node => this.removeNode(node, true));
    // removing a node also removes the names of its outputs
    this.variables = variables.map(variable => ({ ...variable }));

    // inputs decide the ports, so these nodes get their wires again
    const changed = this.nodes.filter(node => JSON.stringify(node.inputs) !== JSON.stringify(getSaved(node).inputs));
    const isSaved = (wire: BaseWire) => {
      const [from, to] = wire.getPorts().sort((a, b) => b.direction.localeCompare(a.direction));
      const { ports } = getSaved(from.node);
      return ports[from.type === 'flow' ? 'flow_out' : 'out'][from.id]
        ?.some(({ nodeId, id }) => nodeId === to.node._id && id === to.id);
    };
    [...this.render._wires]
      .filter(wire => !isSaved(wire) || wire.getNodes().some(node => changed.includes(node)))
      .forEach(wire => this.render.removeWire(wire));
    changed.forEach(node => {
      node.inputs = _cloneDeep(getSaved(node).inputs);
      node.revision++;
      node.markChanged();
    });

    this.placeNodes(data);
    const order = data.map(({ id }) => String(id));
    this._objects = [...this._objects].sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id)));
    // names of outputs are read from nodes that may have been added after
    this.nodes.filter(node => changed.includes(node) || node.inputs.variable).forEach(node => node.setup());
    this.connectNodes(data);

    const { lastSelected, selection } = this.render;
    if (selection.length) this.render.select(selection.filter(node => this.nodes.includes(node)));
    else if (!this.render._wires.includes(lastSelected as any)) this.render.lastSelected = null;
    this.nodes.forEach(node => this.redrawPorts(node._id));
    this.revision++;
    this.notify('variables');
    this.notify('flow');
    // wires need mounted ports, which React may only do after this returns
    setTimeout(() => this.render.forceUpdate());
  }

  private restoreFunctions (saved: SavedFunction[]) {
    const existing = this.functions;
    const functions = saved.map(({ fluxgram, variables, ...settings }) => {
      const known = existing.find(({ id }) => id === settings.id);
      return known ? { ...settings, canvas: known.canvas } : this.createFunction(settings);
    });
    const ids = [...existing, ...functions].map(({ id }) => id);
    this.setFunctions(functions, [...new Set(ids)]);
    saved.forEach(({ id, fluxgram, variables }) => this.getFunction(id).canvas.restore({ fluxgram, variables }));
  }

  private placeNodes (data: any[]) {
    for (let node of data) {
      const { refNode, inputs, x, y, id } = node;
      const existing = this.getNode(id);
      const instance = existing ?? this.createNode(refNode, { inputs });
      instance._id = id;
      instance.x = x;
      instance.y = y;
      if (!existing) this.addNode(instance);
    }
  }

  private connectNodes (data: any[]) {
    for (let node of data) {
      const instance = this.getNode(node.id);
      this.loadPorts(instance, node.ports.out, ['out', 'in']);
      this.loadPorts(instance, node.ports.flow_out, ['flow_out', 'flow_in']);
    }
  }

  /** A flow with only these nodes, the wires between them, and the variables and functions they use. */
  copyNodes (selected = this.render.selection) {
    const nodes = selected.filter(({ _refNode }) => _refNode !== ENTRY);
    const ids = nodes.map(({ _id }) => _id);
    const functions = listCalled(nodes);
    const variables = this.getVisibleVariables().filter(({ id, source }) =>
      nodes.some(({ inputs }) => inputs.variable === id) && (!source || ids.includes(source.nodeId)));
    const shared = this.root.variables.filter(variable => !variables.includes(variable)
      && functions.some(({ canvas }) => !canvas.ownsVariable(variable.id) && canvas.getVariableNodes(variable.id).length));
    return {
      ...keepConnections(toJSON(nodes, variables), id => ids.includes(id) ? id : undefined),
      functions: this.root.saveFunctions(functions),
      shared: _cloneDeep(shared),
    };
  }

  /** Adds a copied flow and selects it. The position is its top left corner, next to the original by default. */
  pasteNodes (flow: Flow & { shared?: Variable[] }, position?: Position) {
    const { fluxgram, variables = [], functions = [], shared = [] } = _cloneDeep(flow);
    const hasStart = this.parent || this.nodes.some(({ _refNode }) => _refNode === 'start');
    const excluded = [ENTRY, ...hasStart ? ['start'] : [], ...this.parent ? [] : [RETURN]];
    const nodes = fluxgram.filter(({ refNode }) => !excluded.includes(refNode));
    const missing = functions.filter(({ id }) => !this.getFunction(id));
    const unknown = [nodes, ...missing.map(({ fluxgram }) => fluxgram)].flat().find(({ refNode }) => !this.getNodeRef(refNode));
    if (unknown) throw new Error(`Node '${unknown.refNode}' not registered`);
    if (!nodes.length) return [];

    const ids = new Map<string, string>(nodes.map(({ id }) => [id, this.getFreeId()]));
    // a name belongs to one output, so the copy of a named node gets its own
    const named = variables.filter(({ source }) => source && ids.has(source.nodeId))
      .map(variable => ({ ...variable, id: createId(), copyOf: variable.id }));

    const corner = { x: Math.min(...nodes.map(({ x }) => x)), y: Math.min(...nodes.map(({ y }) => y)) };
    let offset = _p.subtract(position ?? corner, corner);
    const isTaken = () => nodes.some(({ x, y }) => this.nodes.some(node => node.x === x + offset.x && node.y === y + offset.y));
    while (isTaken()) offset = _p.add(offset, PASTE_OFFSET);

    const { fluxgram: data } = keepConnections({
      variables: [],
      fluxgram: nodes.map(node => {
        const variable = named.find(({ copyOf }) => copyOf === node.inputs?.variable)?.id;
        return {
          ...node,
          ..._p.add(node, offset),
          id: ids.get(node.id),
          inputs: variable ? { ...node.inputs, variable } : node.inputs,
        };
      }),
    }, id => ids.get(id));

    shared.filter(({ id }) => !this.root.getVariable(id)).forEach(variable => this.root.addVariable(variable));
    this.root.loadFunctions(missing.map(saved => ({ ...saved, name: this.root.getFreeFunctionName(saved.name) })));
    this.placeNodes(data);
    variables.filter(({ id, source }) => !source && !this.getVariable(id)).forEach(variable => this.addVariable(variable));
    named.forEach(({ copyOf, source, ...variable }) =>
      this.addVariable({ ...variable, source: { ...source, nodeId: ids.get(source.nodeId) } }));
    this.connectNodes(data);

    const pasted = data.map(({ id }) => this.getNode(id));
    this.render.select(pasted);
    setTimeout(() => this.render.forceUpdate());
    return pasted;
  }

  removeNodes (nodes: Node[]) {
    [...nodes].forEach(node => this.removeNode(node, true));
    this.render.select([]);
  }

  reload () {
    this.loadJSON(this.toJSON());
  }

  /** Stops the current run, callbacks included, and disposes the objects it created */
  reset () {
    this.scope?.cancel();
    this.scope = null;
    this.isRunning = false;
    this.notify('run');
    this.getCanvases().forEach(({ nodes }) => nodes.forEach(node => node.clearRun()));
    this.render.throttleUpdate();
  }

  runFrom (node: Node, context: Record<any, any> & { scope: Scope }) {
    return runFrom(this, node, context);
  }

  async run (context?) {
    this.reset();
    const scope = new Scope();
    this.scope = scope;
    const start = _find(this._objects, { _refNode: 'start' });
    if (!start) throw new Error('Start node not found');

    this.isRunning = true;
    this.notify('run');
    try {
      await this.runFrom(start, { ...context, scope });
      return { context };
    } finally {
      if (this.scope === scope && !scope.lasting) {
        this.isRunning = false;
        this.notify('run');
      }
    }
  }

  __compile () {
    // TODO(ja0n): a fancy method name huh
  }
}

Wirer._refNodes = {
   ...standardNodes,
   ...ioNodes,
   ...collectionNodes,
   ...operationNodes,
   ...loopNodes,
   ...libraryNodes,
   ...variableNodes,
   ...functionNodes,
};
