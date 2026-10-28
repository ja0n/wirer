import React from 'react';
import { GuiConfig } from '../../Node'
import { WirerContext } from './Container';

type Props = {
  gui: GuiConfig;
  values: Record<string, any>;
  onChange?: Function;
}

type FieldProps = {
  id: string;
  config: GuiConfig[string];
  value: any;
  onChange?: Function;
}

const parsers = { number: Number, text: String, select: String, boolean: (value: string) => value === 'true' };

export const isField = ({ type }: GuiConfig[string]) => type in parsers;

export const Field = ({ id, config, value, onChange }: FieldProps) => {
  const { themeStyles } = React.useContext(WirerContext).render;
  const { label, type } = config;
  const options = type === 'boolean' ? [true, false] : config.options;
  const handleChange = event => onChange?.({ event, id, value: parsers[type](event.target.value) });

  if (options) {
    return (
      <select className="wirer-input" aria-label={label} value={String(value)} onChange={handleChange} style={themeStyles.nodeInput}>
        {options.map(option => (
          <option key={String(option)} value={String(option)}>{String(option)}</option>
        ))}
      </select>
    );
  }

  return (
    <input
      className="wirer-input"
      aria-label={label}
      type={type}
      defaultValue={value}
      onChange={handleChange}
      style={{ ...themeStyles.nodeInput, ...themeStyles.nodeInputPadding }}
    />
  );
};

export const Form = ({ gui, values, onChange }: Props) => {
  const { themeStyles } = React.useContext(WirerContext).render;

  return (
    <form>
      {Object.entries(gui).filter(([, config]) => isField(config)).map(([id, config]) => (
        <label key={id} className="wirer-field" style={themeStyles.nodeInputLabel}>
          <span>{config.label}</span>
          <Field id={id} config={config} value={values[id]} onChange={onChange} />
        </label>
      ))}
    </form>
  );
};

export default Form;
