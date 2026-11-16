import React from 'react';
import PortModel from '../../Port';
import { getTypeable, getShownType, parseValue, ValueType } from '../../values';
import { WirerContext } from './Container';
import PortShape from './PortShape';
import { classNames } from '../../utils/dom';

const typeLabels = { text: 'Text', number: 'Number', boolean: 'True or false' };

const TypePicker = ({ port }: { port: PortModel }) => {
  const { node, name, label } = port;
  const picked = node.inputs.argTypes?.[name];
  const shown = getShownType(port);
  const typeable = getTypeable(port);

  const handleChange = event => {
    const type: ValueType = event.target.value || undefined;
    const value = node.inputs.args?.[name];
    node.setArgType(name, type);
    if (value !== undefined) node.setArg(name, parseValue(String(value), typeable, type));
  };

  return (
    <span className="wirer-type-picker" title={picked ? typeLabels[picked] : `Automatic: ${typeLabels[shown] ?? 'any type'}`}>
      <svg viewBox="0 0 18 18" className={`wirer-type-${shown}`}><PortShape type={shown} /></svg>
      <select aria-label={`Type of ${label}`} value={picked ?? ''} onChange={handleChange}>
        <option value="">Automatic</option>
        {typeable.map(type => <option key={type} value={type}>{typeLabels[type]}</option>)}
      </select>
    </span>
  );
};

/** The value typed on a port that has no wire. */
const ArgField = ({ port }: { port: PortModel }) => {
  const { themeStyles } = React.useContext(WirerContext).render;
  const { node, name, label, options, optional } = port;
  const typeable = getTypeable(port);
  if (!name || !typeable.length) return null;

  const picked: ValueType = node.inputs.argTypes?.[name] ?? (typeable.length === 1 ? typeable[0] : undefined);
  const value = node.inputs.args?.[name];
  const hint = optional ? 'optional' : 'required';
  const props = {
    className: 'wirer-input wirer-input-code',
    'aria-label': label,
    style: themeStyles.nodeInput,
    onChange: event => node.setArg(name, parseValue(event.target.value, typeable, picked)),
  };
  const canPickType = typeable.length > 1 && !options;
  const choices = options ?? (picked === 'boolean' && ['true', 'false']);

  return (
    <span className={classNames('wirer-arg', canPickType && 'has-type')}>
      {choices ? (
        <select {...props} value={value === undefined ? '' : String(value)}>
          <option value="">{hint}</option>
          {choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      ) : (
        <input
          // a number field cannot show text, so switching types starts a new one
          key={`${picked} ${node.revision}`}
          {...props}
          type={picked === 'number' ? 'number' : 'text'}
          step="any"
          defaultValue={value}
          placeholder={hint}
        />
      )}
      {canPickType && <TypePicker port={port} />}
    </span>
  );
};

export default ArgField;
