import React from 'react';

import { Field, isField } from './Form';
import { Port } from './PortList';
import ArgField from './ArgField';
import NodeModel, { GuiConfig } from '../../Node'
import PortModel from '../../Port';
import { EditorContext, WirerContext } from './Container';
import { classNames } from '../../utils/dom';
import { getMissingInputs } from '../../problems';
import { CALL, ENTRY, RETURN } from '../../functions';

type Props = {
  wrapper: NodeModel;
  title: string;
  bgColor: string;
  gui?: GuiConfig;
  className?: string;
  inputs:  Record<string, any>;
  onChange: Function;
}

// these show the name of their function
const NAMED_BY_FUNCTION = [CALL, ENTRY, RETURN];

const Title = ({ node, style }: { node: NodeModel, style?: React.CSSProperties }) => {
  const [isNaming, setNaming] = React.useState(false);
  const isLeftByKey = React.useRef(false);
  if (NAMED_BY_FUNCTION.includes(node._refNode)) return <span className="wirer-node-title" style={style}>{node.title}</span>;
  if (!isNaming) {
    return (
      <span
        className="wirer-node-title"
        style={style}
        title={`${node.cfg.title}\nDouble-click to name it, or press Enter`}
        role="button"
        tabIndex={0}
        ref={ref => {
          if (!ref || !isLeftByKey.current) return;
          isLeftByKey.current = false;
          ref.focus();
        }}
        onDoubleClick={() => setNaming(true)}
        onKeyDown={event => {
          if (!['Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          setNaming(true);
        }}
      >
        {node.title}
      </span>
    );
  }

  const rename = (event: React.FocusEvent<HTMLInputElement>) => {
    const name = event.target.value.trim();
    setNaming(false);
    if (name !== node.title) node.onChange({ id: 'nodeName', value: name || undefined });
  };
  return (
    <input
      className="wirer-input wirer-node-name"
      aria-label={`Name of ${node.title}`}
      defaultValue={node.title}
      autoFocus
      onFocus={event => event.target.select()}
      onBlur={rename}
      onKeyDown={event => {
        if (event.key === 'Escape') event.currentTarget.value = node.title;
        if (!['Enter', 'Escape'].includes(event.key)) return;
        isLeftByKey.current = true;
        event.currentTarget.blur();
      }}
    />
  );
};

const MemberSelect = ({ id, config, value, onChange }) => {
  const { render } = React.useContext(WirerContext);
  const [isOpen, setOpen] = React.useState(false);

  // the search list takes the place of the menu when there is one
  const openPicker = (event: React.SyntheticEvent) => {
    if (!render.openPicker) return;
    event.preventDefault();
    if (isOpen) return render.openPicker(null);
    setOpen(true);
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    render.openPicker({
      ...render.toLocal({ clientX: left, clientY: bottom + 4 }),
      label: `Search ${config.label}`,
      items: [...config.options]
        .sort((a, b) => Number(b === value) - Number(a === value))
        .map(option => ({ id: option, label: option, isCurrent: option === value })),
      onPick: picked => picked !== value && onChange({ id, value: picked }),
      onClose: () => setOpen(false),
    });
  };

  return (
    <span className={classNames('wirer-member', isOpen && 'is-open')}>
      {config.header}
      <select
        aria-label={config.label}
        title={`${value ?? config.header}\nClick to choose another`}
        value={value}
        onChange={event => onChange({ event, id, value: event.target.value })}
        onMouseDown={openPicker}
        onKeyDown={event => ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key) && openPicker(event)}
      >
        {config.options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </span>
  );
};

const RowAdder = ({ node }: { node: NodeModel }) => {
  const { label, suggest } = node.cfg.rows;
  if (!suggest) return <button type="button" className="wirer-row-add" onClick={() => node.addRow()}>{label}</button>;

  const listId = `${node.key}-fields`;
  return (
    <form
      className="wirer-row-form"
      onSubmit={event => {
        event.preventDefault();
        const name = (new FormData(event.currentTarget).get('name') as string).trim();
        if (name) node.addRow(name);
        event.currentTarget.reset();
      }}
    >
      <input className="wirer-input wirer-input-code" name="name" list={listId} aria-label="Field name" placeholder="field name" autoComplete="off" />
      <datalist id={listId}>{suggest(node).map(name => <option key={name} value={name} />)}</datalist>
      <button type="submit" className="wirer-row-add">{label}</button>
    </form>
  );
};

const InputCell = ({ port, isMissing, onRemove }: { port: PortModel, isMissing?: boolean, onRemove?: () => void }) => (
  <>
    <Port port={port} />
    {port.label && (
      <span className={classNames('wirer-label', port.optional && 'is-optional')}>{port.label}{isMissing && <span className="wirer-missing" title="Needs a value"> *</span>}</span>
    )}
    {!port.connections.length && <ArgField key={port.name} port={port} />}
    {onRemove && (
      <button type="button" className="wirer-row-remove" aria-label={`Remove ${port.label}`} onClick={onRemove}>×</button>
    )}
  </>
);

/** Takes a wire to add an input or output, a click adds an empty one. */
const Adder = ({ port }: { port: PortModel }) => {
  const { definition } = port.node.wirer;
  const isInput = port.direction === 'out';
  const add = () => port.node.wirer.updateFunction(definition.id, isInput
    ? { inputs: [...definition.inputs, {}] }
    : { outputs: [...definition.outputs, {}] });
  const button = <button type="button" className="wirer-row-remove wirer-adder" aria-label={`Add ${port.label}`} onClick={add}>+ {port.label}</button>;
  return isInput ? <>{button}<Port port={port} /></> : <><Port port={port} />{button}</>;
};

const Node = (props: Props) => {
  const {
    title, bgColor, gui,
    inputs, onChange, wrapper,
    className
  } = props;
  const wirer = React.useContext(WirerContext);
  const hasEditor = React.useContext(EditorContext);
  const themeStyles = wirer.render.themeStyles;
  const isSelected = wirer.render.selection.includes(wrapper);
  const headerStyle = {
    color: wrapper.cfg.color,
    ...themeStyles.nodeHeader,
    ...(isSelected && themeStyles.nodeHeaderSelected),
  };
  const nodeStyle = {
    '--wirer-node-color': bgColor,
    minWidth: wrapper.minWidth,
    ...themeStyles.nodeContainer,
  } as React.CSSProperties;

  const fields = Object.entries(gui).filter(([, config]) => isField(config));
  const headerFields = fields.filter(([, { header }]) => header);
  const { in: inputPorts, out, flow_in, flow_out } = wrapper._ports;
  // what goes on without a choice is in the header, so steps line up
  const [headerIn, headerOut] = [flow_in[0], flow_out[0]].map(port => port && !port.label ? port : undefined);

  const missing = getMissingInputs(wrapper);
  const message = wrapper.problem ?? wrapper.error;

  const left = [
    ...flow_in.filter(port => port !== headerIn).map((port, index) => <InputCell key={`flow ${index}`} port={port} />),
    ...inputPorts.map((port, index) => (
      <InputCell key={index} port={port} isMissing={missing.includes(port)} onRemove={wrapper.cfg.rows && (() => wrapper.removeRow(index))} />
    )),
    ...fields.filter(([, { header }]) => !header).map(([id, config]) => (
      <React.Fragment key={`${id} ${wrapper.revision}`}>
        {fields.length > 1 && <span className="wirer-label">{config.label}</span>}
        <Field id={id} config={config} value={inputs[id]} onChange={onChange} />
      </React.Fragment>
    )),
  ];
  const right = [...flow_out.filter(port => port !== headerOut), ...out].map((port, index) => (
    <React.Fragment key={index}>
      {wirer.getNamedOutput(port)
        ? <span className="wirer-name">{wirer.getNamedOutput(port).name}</span>
        : port.label && <span className="wirer-label-out">{port.label}</span>}
      <Port port={port} />
    </React.Fragment>
  ));
  if (wrapper.adder) (wrapper.adder.direction === 'in' ? left : right).push(<Adder key="add" port={wrapper.adder} />);
  const rows = Array.from({ length: Math.max(left.length, right.length) }, (_, index) => index);

  return (
    <article style={nodeStyle} className={classNames('wirer-node', isSelected && 'is-selected', message && 'has-error',
      wrapper._refNode === ENTRY && 'is-entry', wrapper._refNode === RETURN && 'is-return', className)}>
      <header style={headerStyle} className="wirer-node-header">
        {headerIn && <Port port={headerIn} />}
        <Title node={wrapper} style={themeStyles.nodeHeaderName} />
        {headerFields.map(([id, config]) => (
          <MemberSelect key={id} id={id} config={config} value={inputs[id]} onChange={onChange} />
        ))}
        {wrapper._refNode === CALL && hasEditor && wirer.getFunction(inputs.function) && (
          <button type="button" className="wirer-node-open" aria-label={`Open ${title}`} onClick={() => wirer.open(inputs.function, wrapper)}>Open</button>
        )}
        {wrapper._refNode !== ENTRY && (
          <button
            type="button"
            className="wirer-node-delete"
            aria-label={`Delete ${title}`}
            style={themeStyles.nodeHeaderDelete}
            onClick={() => wirer.removeNode(wrapper, true)}
          >×</button>
        )}
        {headerOut && <Port port={headerOut} />}
      </header>
      {rows.length > 0 && (
        <ul className="wirer-rows">
          {rows.map(index => (
            <li key={index} className="wirer-row">
              <span className="wirer-cell-in">{left[index]}</span>
              <span className="wirer-cell-out">{right[index]}</span>
            </li>
          ))}
        </ul>
      )}
      {wrapper.cfg.rows && <RowAdder node={wrapper} />}
      {message && <p className="wirer-error">{message}</p>}
    </article>
  );
};

export default Node;
