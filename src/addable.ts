import type BaseWire from './BaseWire';
import type Port from './Port';
import type { PortMeta } from './Node';
import type Wirer from './Wirer';
import { CALL, ENTRY, RETURN, toPorts } from './functions';
import { describeVariable, isReadOnly } from './variables';
import { getChoices, isAssignable, isStatic, listConstructors, qualify, shortName, Signature, ROOT } from './nodes/library';

type Ports = Record<'in' | 'out' | 'flow_in' | 'flow_out', PortMeta[]>;

export type Addable = {
  id: string;
  group: string;
  label: string;
  /** What the node does with the member: call, get, set or new. */
  verb?: string;
  detail?: string;
  fill: string;
  refNode: string;
  inputs?: Record<string, any>;
  ports: Ports;
  /** Too many to browse, so only offered when searching. */
  searchOnly?: boolean;
};

// offered per member or per variable instead
const HIDDEN_NODES = ['lib', 'new', 'call', 'get', 'set', 'getVariable', 'setVariable', CALL, ENTRY, RETURN];

// an object built from fields is not an instance of any class
function fitsObject (wirer: Wirer, output: PortMeta, input: PortMeta) {
  return output.dataType === 'object'
    ? !isAssignable(wirer, input.dataType, input.dataType)
    : isAssignable(wirer, output.dataType, input.dataType);
}

// the classes behind a union or an interface are not known, those get the benefit of the doubt
function mayFitObject (wirer: Wirer, output: PortMeta, input: PortMeta) {
  const isKnown = (type: string) => isAssignable(wirer, type, type);
  if (!isKnown(input.dataType)) return true;
  // an object built from fields is never an instance
  if (output.dataType === 'object') return false;
  if (!isKnown(output.dataType)) return true;
  // a value declared as the base class can still be the right one
  return isAssignable(wirer, output.dataType, input.dataType) || isAssignable(wirer, input.dataType, output.dataType);
}

function fits (wirer: Wirer, output: PortMeta, input: PortMeta, checkObject = fitsObject) {
  if (!output.types || !input.types) return true;
  if (!output.types.length) return false;
  if ([...output.types, ...input.types].includes('unknown')) return true;
  const shared = output.types.filter(type => input.types.includes(type));
  return shared.some(type => type !== 'object')
    || (shared.length > 0 && checkObject(wirer, output, input));
}

/** The first port that a wire coming from `from` can go to. */
export function findPort<T extends PortMeta> (wirer: Wirer, from: Port, ports: Record<keyof Ports, T[]>): T | undefined {
  const isOutput = from.direction === 'out';
  if (from.type === 'flow') return ports[isOutput ? 'flow_in' : 'flow_out'][0];
  return isOutput
    ? ports.in.find(port => fits(wirer, from, port))
    : ports.out.find(port => fits(wirer, port, from));
}

/** Whether a person can draw this wire, false only when the types clearly do not match. The ports of a moved wire count as free. */
export function canWire (wirer: Wirer, from: Port, to: Port, moved?: BaseWire) {
  const hasRoom = (port: Port) => port.available || moved?.getPorts().includes(port);
  if (!from.isCompatible(to) || !hasRoom(from) || !hasRoom(to) || (from.isAdder && to.isAdder)) return false;
  const [output, input] = from.direction === 'out' ? [from, to] : [to, from];
  return from.type === 'flow' || fits(wirer, output, input, mayFitObject);
}

const times = (length: number, metas: PortMeta[] = []) => Array.from({ length }, (_, index) => metas[index] ?? {});

function getSignaturePorts (wirer: Wirer, library: string, { params, returns, returnTypes }: Signature, own?: string) {
  const callbacks = params.filter(({ callback }) => callback);
  return {
    in: params.filter(({ callback }) => !callback)
      .map(({ type, types }) => ({ types, dataType: qualify(wirer, library, type) })),
    out: [
      { types: returnTypes, dataType: returns === 'this' ? own : qualify(wirer, library, returns) },
      ...callbacks.flatMap(({ callback }) => callback)
        .map(({ type, types }) => ({ types, dataType: qualify(wirer, library, type) })),
    ],
    flow_in: [],
    flow_out: callbacks.map(() => ({})),
  };
}

function listNodes (wirer: Wirer): Addable[] {
  // functions begin at their inputs
  const hasStart = wirer.parent || wirer.nodes.some(node => node._refNode === 'start');
  return Object.entries(wirer.getNodeRefs())
    .filter(([name]) => !HIDDEN_NODES.includes(name) && !(name === 'start' && hasStart))
    .flatMap(([name, { title = name, group = 'Custom', fill, ports, portMeta = {}, variants }]) =>
      (variants ?? [{ label: title, group, inputs: undefined, portMeta }]).map(variant => ({
        id: variants ? `${name} ${variant.label}` : name,
        group: variant.group,
        label: variant.label,
        fill,
        refNode: name,
        inputs: variant.inputs,
        ports: {
          in: variants ? variant.portMeta.in : times(ports.data_in, portMeta.in),
          out: times(ports.data_out, variant.portMeta.out),
          flow_in: times(ports.flow_in),
          flow_out: times(ports.flow_out),
        },
      })));
}

export function listVariables (wirer: Wirer): Addable[] {
  return wirer.getVisibleVariables().flatMap(variable => {
    const port = describeVariable(wirer, variable);
    const create = (verb: string, refNode: string, ports: Ports) => ({
      id: `${verb} variable ${variable.id}`,
      group: 'Variables',
      verb,
      label: variable.name,
      fill: wirer.getNodeRef(refNode).fill,
      refNode,
      inputs: { variable: variable.id },
      ports,
    });
    return [
      create('get', 'getVariable', { in: [], out: [port], flow_in: [], flow_out: [] }),
      ...isReadOnly(variable) ? [] : [
        create('set', 'setVariable', { in: [port], out: [port], flow_in: [{}], flow_out: [{}] }),
      ],
    ];
  });
}

function listFunctions (wirer: Wirer): Addable[] {
  const { definition } = wirer;
  const create = (id: string, label: string, refNode: string, ports: Partial<Ports>, inputs?: Record<string, any>) => ({
    id, group: 'Functions', label, fill: wirer.getNodeRef(refNode).fill, refNode, inputs,
    ports: { in: [], out: [], flow_in: [], flow_out: [], ...ports },
  });
  // a value is read from one return only
  const canReturn = definition && (definition.isStep || !wirer.nodes.some(({ _refNode }) => _refNode === RETURN));
  return [
    create('new function', 'New function', CALL, { flow_in: [{}], flow_out: [{}] }),
    ...canReturn ? [
      create('return', 'return', RETURN, { in: toPorts(definition.outputs), flow_in: definition.isStep ? [{}] : [] }),
    ] : [],
    ...wirer.root.functions.map(({ id, name, isStep, inputs, outputs }) => {
      const flow = isStep ? [{}] : [];
      return create(`function ${id}`, name, CALL, { in: toPorts(inputs), out: toPorts(outputs), flow_in: flow, flow_out: flow }, { function: id });
    }),
  ];
}

function listNew (wirer: Wirer): Addable[] {
  return Object.entries(listConstructors(wirer)).map(([member, signature]) => {
    const { library, returns, label } = signature;
    return {
      id: `new ${member}`,
      group: library,
      verb: 'new',
      label: `${library}.${returns}`,
      detail: label.slice(label.indexOf('(')),
      fill: wirer.getNodeRef('new').fill,
      refNode: 'new',
      inputs: { member },
      ports: getSignaturePorts(wirer, library, signature),
    };
  });
}

function listMembers (wirer: Wirer, type: string, inherited: boolean, searchOnly = false): Addable[] {
  const [library] = type.split('.');
  const receiver = { types: ['object'], dataType: type };

  return ['call', 'get', 'set'].flatMap(verb =>
    Object.entries(getChoices(wirer, verb, type, inherited)).map(([key, choice]) => {
      const { member, signature, types } = choice;
      const value = { types, dataType: qualify(wirer, library, choice.type) };
      const ports = signature
        ? getSignaturePorts(wirer, library, signature, type)
        : { in: verb === 'set' ? [value] : [], out: verb === 'get' ? [value] : [], flow_in: [], flow_out: [] };
      const flow = verb === 'get' ? [] : [{}];

      return {
        id: `${verb} ${type} ${key}`,
        group: library,
        verb,
        label: `${shortName(type)}.${member}`,
        detail: key.slice(member.length),
        fill: wirer.getNodeRef(verb).fill,
        refNode: verb,
        inputs: { type, member: key },
        ports: { ...ports, in: [receiver, ...ports.in], flow_in: flow, flow_out: [...flow, ...ports.flow_out] },
        searchOnly: searchOnly || isStatic(type, member),
      };
    })
  );
}

/** Everything that can be added, or only what a wire coming from `from` can go to. */
export function listAddable (wirer: Wirer, from?: Port): Addable[] {
  const libraries = Object.entries(wirer.getLibraries());
  const ownType = from?.type === 'data' && from.direction === 'out' ? from.dataType : undefined;
  const own = ownType ? listMembers(wirer, ownType, true) : [];

  const functions = libraries.filter(([, { root }]) => root)
    .flatMap(([name]) => listMembers(wirer, `${name}.${ROOT}`, true));
  const members = libraries.flatMap(([name, { catalog }]) => Object.keys(catalog.classes)
    .map(className => `${name}.${className}`)
    // `own` already has these, inherited ones included
    .filter(type => !type.endsWith(`.${ROOT}`) && !isAssignable(wirer, ownType, type))
    .flatMap(type => listMembers(wirer, type, false, true)));

  const items = [...own, ...listFunctions(wirer), ...listVariables(wirer), ...listNodes(wirer), ...listNew(wirer), ...functions, ...members];
  return from ? items.filter(({ ports }) => findPort(wirer, from, ports)) : items;
}

type Searchable = Pick<Addable, 'label'> & Partial<Pick<Addable, 'group' | 'verb' | 'detail' | 'searchOnly'>>;

/** Items matching every word, the closest names first. */
export function search<T extends Searchable> (items: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items.filter(({ searchOnly }) => !searchOnly);

  const rank = ({ label }: T) => {
    const name = label.toLowerCase().split('.').pop();
    return [
      words.includes(name),
      words.some(word => name.startsWith(word)),
      words.some(word => name.includes(word)),
      true,
    ].indexOf(true);
  };
  return items
    .filter(({ group, verb, label, detail }) => {
      const text = [group, verb, label, detail].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    })
    .map(item => ({ item, order: rank(item) }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}
