import React from 'react';
import Wirer from '../../Wirer';
import type { Addable } from '../../addable';
import { describeVariable, Variable, VariableType } from '../../variables';
import { parseValue, ValueType } from '../../values';
import { dragItem } from './SearchList';
import PortShape from './PortShape';

const typeLabels: Record<VariableType, string> = {
  number: 'Number', text: 'Text', boolean: 'True or false', any: 'Anything',
};

const parse = (text: string, type: VariableType) =>
  parseValue(text, type === 'any' ? ['text', 'number'] : [type]);

const NameField = ({ canvas, variable }: { canvas: Wirer, variable: Variable }) => {
  const [name, setName] = React.useState(variable.name);
  React.useEffect(() => setName(variable.name), [variable.name]);

  const rename = () => {
    canvas.updateVariable(variable.id, { name });
    // the canvas may keep the old name, or add a number to a taken one
    setName(canvas.getVariable(variable.id).name);
  };

  return (
    <input
      className="wirer-input"
      aria-label="Name"
      value={name}
      onChange={event => setName(event.target.value)}
      onBlur={rename}
      onKeyDown={event => event.key === 'Enter' && rename()}
    />
  );
};

const ValueFields = ({ canvas, variable }: { canvas: Wirer, variable: Variable }) => {
  const { id, name, type = 'any', value, constant = false } = variable;
  const update = (changes: Partial<Variable>) => canvas.updateVariable(id, changes);
  const fieldProps = {
    className: 'wirer-input wirer-input-code',
    'aria-label': `${constant ? 'Value' : 'Starting value'} of ${name}`,
    onChange: event => update({ value: parse(event.target.value, type) }),
  };

  return (
    <>
      <div className="wirer-variable-row">
        <select
          className="wirer-input"
          aria-label={`Type of ${name}`}
          value={type}
          onChange={event => {
            const next = event.target.value as VariableType;
            update({ type: next, value: value === undefined ? undefined : parse(String(value), next) });
          }}
        >
          {Object.entries(typeLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {type === 'boolean' ? (
          <select {...fieldProps} value={value === undefined ? '' : String(value)}>
            <option value="">no value</option>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : (
          <input
            key={`${type} ${canvas.revision}`}
            {...fieldProps}
            type={type === 'number' ? 'number' : 'text'}
            step="any"
            defaultValue={value}
            placeholder={constant ? 'value' : 'starts empty'}
          />
        )}
      </div>
      <label className="wirer-variable-constant">
        <input type="checkbox" checked={constant} onChange={event => update({ constant: event.target.checked })} />
        Constant
      </label>
    </>
  );
};

const VariableEntry = ({ canvas, variable, items }: { canvas: Wirer, variable: Variable, items: Addable[] }) => {
  const [isConfirming, setConfirming] = React.useState(false);
  const { id, name, source } = variable;
  const { types = ['unknown'], from, problem } = describeVariable(canvas, variable);
  const shape = (types.length === 1 ? types[0] : 'unknown') as ValueType;
  const uses = canvas.getVariableNodes(id).length;

  return (
    <li className="wirer-variable">
      <div className="wirer-variable-row">
        <svg className={`wirer-shape wirer-type-${shape}`} viewBox="0 0 18 18"><PortShape type={shape} /></svg>
        <NameField canvas={canvas} variable={variable} />
        <button
          type="button"
          className="wirer-node-delete"
          aria-label={`Delete ${name}`}
          onClick={() => uses ? setConfirming(true) : canvas.removeVariable(id)}
        >×</button>
      </div>
      {source
        ? <p className="wirer-search-note">{problem ?? `Names ${from}`}</p>
        : <ValueFields canvas={canvas} variable={variable} />}
      {isConfirming ? (
        <div role="alert" className="wirer-variable-confirm">
          <p>{uses === 1 ? '1 node uses' : `${uses} nodes use`} {name} and will stop working.</p>
          <button type="button" onClick={() => canvas.removeVariable(id)}>Delete</button>
          <button type="button" autoFocus onClick={() => setConfirming(false)}>Keep</button>
        </div>
      ) : (
        <div className="wirer-variable-row">
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              className="wirer-chip"
              title="Click or drag to add it to the canvas"
              onClick={() => canvas.add(item, canvas.getFreeSpot())}
              {...dragItem(canvas, item)}
            >{item.verb} {name}</button>
          ))}
        </div>
      )}
    </li>
  );
};

/** Where variables, constants and named outputs are declared. */
const VariablesPanel = ({ canvas }: { canvas: Wirer }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => canvas.subscribe(update), [canvas]);
  const items = canvas.listVariables();

  return (
    <aside className="wirer-variables" aria-label="Variables">
      <div className="wirer-variables-content">
        <button type="button" className="wirer-chip" onClick={() => canvas.addVariable({ type: 'number', value: 0 })}>
          Add variable
        </button>
        {!canvas.variables.length && (
          <p className="wirer-search-note">
            A variable keeps a value while the flow runs. To name what a node returns, right-click its output.
          </p>
        )}
        <ul>
          {canvas.variables.map(variable => (
            <VariableEntry
              key={variable.id}
              canvas={canvas}
              variable={variable}
              items={items.filter(({ inputs }) => inputs.variable === variable.id)}
            />
          ))}
        </ul>
      </div>
    </aside>
  );
};

export default VariablesPanel;
