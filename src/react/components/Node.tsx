import React from 'react';

import { Field, isField } from './Form';
import { Port } from './PortList';
import ArgField from './ArgField';
import NodeModel, { GuiConfig } from '../../Node'
import PortModel from '../../Port';
import { WirerContext } from './Container';
import { classNames } from '../../utils/dom';

type Props = {
  wrapper: NodeModel;
  title: string;
  bgColor: string;
  gui?: GuiConfig;
  className?: string;
  inputs:  Record<string, any>;
  onChange: Function;
}

const MemberSelect = ({ id, config, value, onChange }) => {
  const { render } = React.useContext(WirerContext);

  // the search list takes the place of the menu when there is one
  const openPicker = (event: React.SyntheticEvent) => {
    if (!render.openPicker) return;
    event.preventDefault();
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    render.openPicker({
      ...render.toLocal({ clientX: left, clientY: bottom }),
      label: `Search ${config.label}`,
      items: config.options.map(option => ({ id: option, label: option })),
      onPick: value => onChange({ id, value }),
    });
  };

  return (
    <span className="wirer-member">
      {config.header}
      <select
        aria-label={config.label}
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

const InputCell = ({ port }: { port: PortModel }) => (
  <>
    <Port port={port} />
    {port.label && (
      <span className={classNames('wirer-label', port.optional && 'is-optional')}>{port.label}</span>
    )}
    {!port.connections.length && <ArgField key={port.name} port={port} />}
  </>
);

const Node = (props: Props) => {
  const {
    title, bgColor, gui,
    inputs, onChange, wrapper,
    className
  } = props;
  const wirer = React.useContext(WirerContext);
  const themeStyles = wirer.render.themeStyles;
  const isSelected = wirer.render.lastSelected === wrapper;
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

  const left = [
    ...[...flow_in, ...inputPorts].map((port, index) => <InputCell key={index} port={port} />),
    ...fields.filter(([, { header }]) => !header).map(([id, config]) => (
      <React.Fragment key={id}>
        {fields.length > 1 && <span className="wirer-label">{config.label}</span>}
        <Field id={id} config={config} value={inputs[id]} onChange={onChange} />
      </React.Fragment>
    )),
  ];
  const right = [...flow_out, ...out].map((port, index) => (
    <React.Fragment key={index}>
      {wirer.getNamedOutput(port)
        ? <span className="wirer-name">{wirer.getNamedOutput(port).name}</span>
        : port.label && <span className="wirer-label-out">{port.label}</span>}
      <Port port={port} />
    </React.Fragment>
  ));
  const rows = Array.from({ length: Math.max(left.length, right.length) }, (_, index) => index);

  return (
    <article style={nodeStyle} className={classNames('wirer-node', isSelected && 'is-selected', wrapper.problem && 'has-error', className)}>
      <header style={headerStyle} className="wirer-node-header">
        <span className="wirer-node-title" style={themeStyles.nodeHeaderName}>{title}</span>
        {headerFields.map(([id, config]) => (
          <MemberSelect key={id} id={id} config={config} value={inputs[id]} onChange={onChange} />
        ))}
        <button
          type="button"
          className="wirer-node-delete"
          aria-label={`Delete ${title}`}
          style={themeStyles.nodeHeaderDelete}
          onClick={() => wirer.removeNode(wrapper, true)}
        >×</button>
      </header>
      <ul className="wirer-rows">
        {rows.map(index => (
          <li key={index} className="wirer-row">
            <span className="wirer-cell-in">{left[index]}</span>
            <span className="wirer-cell-out">{right[index]}</span>
          </li>
        ))}
      </ul>
      {wrapper.problem && <p className="wirer-error">{wrapper.problem}</p>}
    </article>
  );
};

export default Node;
