import _isNil from 'lodash/isNil';
import set from 'lodash/set';
import forEach from 'lodash/forEach';
import _findIndex from 'lodash/findIndex';
import _times from 'lodash/times';
import _uniqueId from 'lodash/uniqueId';
import Port from './Port'
import { DataPort, FlowPort } from './ports';
import BaseWire from './BaseWire';

import { SVGContainer } from './blockBuilder';
import { getParentSvg } from './utils/dom';
import Wirer from './Wirer';
import type { ValueType } from './values';
import { blame } from './problems';
import { resumable } from './resumable';

export type NodeConfig = {
  id?: string;
  x?: number;
  y?: number;
  rx?: number;
  ry?: number;
  width?: number;
  height?: number;
  title?: string;
  /** Heading in the list of nodes to add. */
  group?: string;
  fill?: string;
  /** Colour of the title, for dark fills. */
  color?: string;
  stroke?: string;
  gui?: GuiConfig;
  icon?: string;
  /** Drawn as a name with its output, without a header. */
  pill?: boolean;
  /** Listed in place of the node itself, each with its own inputs. */
  variants?: { label: string, group: string, inputs: Record<string, any>, portMeta: NodeConfig['portMeta'] }[];
  /** Lets people add and remove inputs. With `suggest`, they give each one a name. */
  rows?: { label: string, suggest?: (node: Node) => string[] };
  inputs?: Record<string, any>
  ports?: PortCount;
  portMeta?: Partial<Record<keyof PortMap, PortMeta[]>>;
  behavior?: (this: Node, findById: Wirer['getNode'], context: Record<any, any>) => any;
  onAttach?: (node: Node, data: AttachData) => any;
  onInputChange?: (node: Node, change: { id, value }) => any;
  /** Derives gui and dynamic ports from node.inputs. */
  onSetup?: (node: Node) => any;
};

export type AttachData = { from: Port, to: Port };

export type PortMeta = {
  label?: string;
  dataType?: string;
  /** Key of the typed value in `inputs.args`. */
  name?: string;
  /** Accepted `ValueType`s, plain strings because catalogs are JSON. */
  types?: string[];
  options?: string[];
  /** Reference to the fields of an options object, for `getFields`. */
  fields?: string;
  optional?: boolean;
};

export type PortCount = {
  flow_in: number;
  flow_out: number;
  data_in: number;
  data_out: number;
}

export type PortMap = {
  flow_in: Port[];
  flow_out: Port[];
  in: Port[]; // data_in
  out: Port[]; // data_out
}

export type GuiConfig = {
  [key: string]: {
    label: string;
    type: string;
    options?: (string|boolean|number)[];
    /** Shows a select in the header, with this text in place of the chosen option. */
    header?: string;
  }
}

const STEP_VISIBLE = 300;

const defaultConfig = {
  x: 0,
  y: 0,
  strokeWidth: 3,
  marginLeft: 0,
  width: 90,
  opacity: 1,
  height: 50,
  rx: 20,
  ry: 20,
  fill: '#1F8244',
  stroke: '#000000',
  gui: {},
};

const readValue = resumable(function* (this: Node, getNode, context, id?) {
  // reading the result of a flow step must not run it again
  if (!_isNil(id) && context?.scope && (this._ports.flow_in.length || context.scope.has(this, id))) {
    return context.scope.get(this, id);
  }

  try {
    const outputs = yield this.behavior(getNode, context);
    if (_isNil(id)) return outputs;
    this.remember(id, outputs[id]);
    return outputs[id];
  } catch (error) {
    throw blame(error, this);
  }
});

export default class Node {
  wirer: Wirer;
  // unlike _id, never repeats between flows
  key = _uniqueId('node');
  _id?: string;
  _ports: PortMap;
  // TODO: split dynamic ports
  // _extraPorts: PortMap;
  _refNode: string;
  _el: HTMLElement | SVGAElement; // _domElement || _element
  _states: { dragging: boolean };
  x: number;
  y: number;
  wires: BaseWire[];
  /** An extra port of a function's halves, never saved. */
  adder?: Port;
  behavior: Function; // run
  cfg: NodeConfig; // config
  minWidth?: number;
  gui: GuiConfig; // inputsConfig
  inputs: Record<string, any>;
  /** Changes when undo or redo changed its inputs, for fields that keep their own text. */
  revision = 0;
  /** Why the node cannot run, shown on it. */
  problem?: string;
  /** What went wrong the last time it ran. */
  error?: string;
  private steps = 0;
  private stepTimer?: ReturnType<typeof setTimeout>;
  private ranAgain = false;

  constructor (custom: NodeConfig = {}) {
    const cfg = { ...defaultConfig, ...custom };
    const { behavior, ports, gui, id, x, y, inputs } = cfg;

    this._refNode = id;
    // this._container = null;
    this.behavior = behavior;
    this.cfg = cfg;
    this.minWidth = custom.width;
    this.gui = Object.assign({}, gui); // inputs
    // this.values = inputs || {};
    this.inputs = inputs || {}; // inputValues
    this.x = x || 0;
    this.y = y || 0;
    this._ports = {
      in: [],
      out: [],
      flow_in: [],
      flow_out: [],
    };
    this.wires = [];
    this._states = { dragging: false };

    this.setupPorts({ type: "data", direction: "in", length: ports.data_in })
    this.setupPorts({ type: "data", direction: "out", length: ports.data_out })
    this.setupPorts({ type: "flow", direction: "in", length: ports.flow_in })
    this.setupPorts({ type: "flow", direction: "out", length: ports.flow_out })

    forEach(cfg.portMeta, (metas, key) => {
      metas.forEach((meta, index) => Object.assign(this._ports[key][index], meta));
    });

    // TODO(ja0n): Refactor the gui|inputs|values mess
    // should value be a key inside gui objects?
    forEach(inputs, (value, id) => {
      set(this.gui, [id, 'initialValue'], value);
      set(this.gui, [id, 'value'], value);
    });

    // ReactDOM.render(<Node {...props} />, this._el);
    return this;
  }

  /** The name a person gave it, or what kind of node it is. */
  get title (): string { return this.inputs.nodeName || this.cfg.title; }
  get data () { return this.behavior(); }
  get main () { return this._el.querySelector('#main'); }
  get _svg () { return getParentSvg(this._el); }

  toString () { return `<${[this._id, this._refNode].join(', ')}>`; }

  setupElement () {
    this._el = SVGContainer(this);
  }

  onChange (change: { id: string, value: any }) {
    const { id, value } = change;
    this.cfg.onInputChange?.(this, change);
    this.inputs = { ...this.inputs, [id]: value };
    this.setup();
    this.markChanged();
    this.wirer?.render.throttleUpdate();
  }

  setup () {
    if (!this.wirer) return;
    this.setupOutputs();
    this.wirer.refreshNamedOutputs(this);
  }

  private setupOutputs () {
    if (!this.cfg.onSetup) return;

    const previousTypes = this._ports.out.map(port => port.dataType);
    this.cfg.onSetup(this);

    this._ports.out.forEach((from, index) => {
      if (from.dataType === previousTypes[index]) return;
      for (const { nodeId, id } of [...from.connections]) {
        const node = this.wirer.getNode(nodeId);
        node.onAttach({ from, to: node.getPort('in', id) });
      }
    });
  }

  onAttach (data: AttachData) {
    if (this.cfg.onAttach) {
      return this.cfg.onAttach(this, data);
    }
  }

  delete () {
    // for (let wire of [...this.wires])
    //   wire.delete();
  }

  getPort (type: string, id: string | number) {
    return this.getPorts(type)[id];
  }

  getPorts (type: string): Port[] {
    return this._ports[type];
  }

  async getPortValue (type = 'in', index = 0, connection = 0, context = {}) {
    return this.readPort(type, index, connection, context);
  }

  private readPort (type: string, index: number, connection: number, context: Record<any, any>) {
    const portConn = this.getPort(type, index).connections[connection];
    const portNode = portConn && this.wirer.getNode(portConn.nodeId);
    const getNode = this.wirer.getNode.bind(this.wirer)

    if (portNode) {
      return portNode.getValue(getNode, context, portConn.id);
    }

    return null;
  }

  getArg (index: number) {
    return this.inputs.args?.[this.getPort('in', index).name];
  }

  hasValue (index: number) {
    return this.getPort('in', index).connections.length > 0 || this.getArg(index) !== undefined;
  }

  /** The connected value, or else the one typed on the port. A promise only if something had to wait. */
  getInput (index: number, context = {}) {
    return this.getPort('in', index).connections.length
      ? this.readPort('in', index, 0, context)
      : this.getArg(index);
  }

  setArg (name: string, value: any) {
    this.onChange({ id: 'args', value: { ...this.inputs.args, [name]: value } });
  }

  setArgType (name: string, type?: ValueType) {
    this.onChange({ id: 'argTypes', value: { ...this.inputs.argTypes, [name]: type } });
  }

  getRows (): string[] {
    return this.inputs.rows ?? [];
  }

  addRow (name?: string) {
    const rows = this.getRows();
    const next = name ?? String(Math.max(-1, ...rows.map(Number)) + 1);
    if (!rows.includes(next)) this.onChange({ id: 'rows', value: [...rows, next] });
  }

  removeRow (index: number) {
    const { [this.getRows()[index]]: removed, ...args } = this.inputs.args ?? {};
    this.inputs = { ...this.inputs, args };
    this.onChange({ id: 'rows', value: this.getRows().filter((_, row) => row !== index) });
  }

  /** The outputs, or the one with the id. A promise only if something had to wait. */
  getValue (getNode, context, id?) {
    return readValue.call(this, getNode, context, id);
  }

  /** Keeps the value to show on the port. */
  remember (id: string | number, value: any) {
    const port = this.getPort('out', id);
    if (port) port.last = { value };
  }

  /** The node was edited, so what went wrong before may be fixed. */
  markChanged () {
    this.error = undefined;
    this._ports = { ...this._ports };
    this.wirer?.notify('flow');
  }

  fail (message: string) {
    this.markChanged();
    this.error = message;
  }

  /** Forgets the previous run. */
  clearRun () {
    this.steps = 0;
    clearTimeout(this.stepTimer);
    this.stepTimer = undefined;
    this.showRunning(false);
    this._ports.out.forEach(port => { port.last = undefined; });
    if (this.error) this.markChanged();
  }

  startStep () {
    this.steps++;
    this.ranAgain = true;
    // asks the element, a function opened during a run gets new ones
    if (this._el && !this._el.hasAttribute('data-running')) this.showRunning(true);
  }

  endStep () {
    this.steps--;
    if (!this.steps && !this.stepTimer) this.hideRunning();
  }

  /** Later, most steps are too quick to be seen. A timer for each step would slow loops down. */
  private hideRunning () {
    this.ranAgain = false;
    this.stepTimer = setTimeout(() => {
      this.stepTimer = undefined;
      if (this.steps) return;
      if (this.ranAgain) this.hideRunning();
      else this.showRunning(false);
    }, STEP_VISIBLE);
  }

  // set on the element, rendering on every step would slow loops down
  private showRunning (isRunning: boolean) {
    const incoming = this.wires.filter(wire => wire.getPorts().some(({ node, direction }) => node === this && direction === 'in'));
    for (const { _el } of [this, ...incoming]) _el?.toggleAttribute('data-running', isRunning);
  }

  removePorts (ports: Port[]) {
    for (let port of ports) this.removePort(port);
  }

  removePort (port: Port) {
    const wires = this.wires.filter(w => w.controlPoints.includes(port));
    for (let wire of wires) {
      wire.delete();
      this.wirer.render.removeWire(wire);
    }
  }

  setupPorts ({ type, direction, length }: { type: string, direction: string, length: number }, offset = 0, meta: PortMeta[] = []) {
    const { key } = getPortMeta(type, direction);
    // discard surplus ports on port configuration change
    this.removePorts(this._ports[key].slice(length + offset));
    this._ports[key].splice(length + offset)

    _times(length, (index) => {
      this.setupPort({ type, direction, id: index + offset });
    });
    meta.forEach(({ label, dataType, name, types, options, fields, optional }, index) => {
      Object.assign(this._ports[key][index + offset], { label, dataType, name, types, options, fields, optional });
    });
    this._ports = { ...this._ports };
  }

  /** Sets all data ports of one side. Ports are numbered, so wires move along with the name of theirs. */
  setupNamedPorts (direction: 'in' | 'out', meta: PortMeta[]) {
    const ports = this._ports[direction];
    const changed = ports.findIndex(({ name }, index) => name !== meta[index]?.name);
    const moving = changed === -1 ? [] : ports.slice(changed);
    const wires = moving.flatMap(({ name, connections }) => connections.map(({ nodeId, id }) =>
      ({ name, other: this.wirer.getNode(nodeId).getPort(direction === 'in' ? 'out' : 'in', id) })));
    this.removePorts(moving);
    this.setupPorts({ type: 'data', direction, length: meta.length }, 0, meta);
    wires.forEach(({ name, other }) => {
      const port = this._ports[direction].find(port => port.name === name);
      if (port) this.wirer.render.sealOrDiscard(...(direction === 'in' ? [other, port] : [port, other]));
    });
  }

  setupPort ({ id, type, direction }: { id: number, type: string, direction: string }, hard = false) {
    const { constructor, key } = getPortMeta(type, direction);
    const port = new constructor({ node: this, id, direction });
    const currentIndex = _findIndex(this._ports[key], { id })
    if (currentIndex != -1) {
      if (hard) this._ports[key][currentIndex] = port;
    } else {
      this._ports[key].push(port);
    }
  }
}

function getPortMeta (type: string, direction: string) {
  const types = {
    'data': { constructor: DataPort, key: `${direction}` },
    'flow': { constructor: FlowPort, key: `flow_${direction}` },
  };
  if (!types[type])
    throw `Port of type "${type}" not found`;
  return types[type];
}