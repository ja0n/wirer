import type Port from './Port';

export type ValueType = 'text' | 'number' | 'boolean' | 'list' | 'object' | 'unknown';

const TYPEABLE: ValueType[] = ['text', 'number', 'boolean'];

/** Types a person can type into the port. */
export function getTypeable ({ types = [] }: Port): ValueType[] {
  return types.includes('unknown') ? TYPEABLE : TYPEABLE.filter(type => types.includes(type));
}

const isNumeric = (text: string) => text.trim() !== '' && Number.isFinite(Number(text));

/** An empty field means no value. Without a picked type, numeric text becomes a number. */
export function parseValue (text: string, typeable: ValueType[], picked?: ValueType) {
  if (text === '') return undefined;
  const type = picked ?? (typeable.length === 1 ? typeable[0] : null);
  if (type === 'text') return text;
  if (type === 'boolean') return text === 'true';
  return typeable.includes('number') && isNumeric(text) ? Number(text) : type === 'number' ? undefined : text;
}

const typeNames = { string: 'text', number: 'number', boolean: 'boolean' };

/** The type drawn on the port. */
export function getShownType (port: Port): ValueType | 'flow' {
  if (port.type === 'flow') return 'flow';

  const { types = [], node, name } = port;
  const typeable = getTypeable(port);
  if (port.direction === 'in' && typeable.length > 1) {
    const typed = typeNames[typeof node.inputs.args?.[name]];
    return node.inputs.argTypes?.[name] ?? typed ?? (types.includes('unknown') ? 'unknown' : typeable[0]);
  }
  return types.length === 1 ? types[0] as ValueType : typeable[0] ?? 'unknown';
}
