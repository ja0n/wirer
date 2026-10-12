import React from 'react';

import SplitSection from './SplitSection';
import Form from './Form';
import NodeModel, { GuiConfig, PortCount } from '../../Node'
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

const Node = (props: Props) => {
  const {
    title, bgColor, gui,
    inputs, onChange, wrapper,
    className
  } = props;
  const wirer = React.useContext(WirerContext);
  const themeStyles = wirer.render.themeStyles;
  const isSelected = wirer.render.lastSelected === wrapper;
  const headerStyle = { ...themeStyles.nodeHeader, ...(isSelected && themeStyles.nodeHeaderSelected) };
  const nodeStyle = { '--wirer-node-color': bgColor, ...themeStyles.nodeContainer } as React.CSSProperties;

  return (
    <article style={nodeStyle} className={classNames('wirer-node', isSelected && 'is-selected', className)}>
      <header style={headerStyle} className="wirer-node-header">
        <span className="wirer-node-title" style={themeStyles.nodeHeaderName}>{title}</span>
        <a className="wirer-node-delete" style={themeStyles.nodeHeaderDelete} onClick={() => wirer.removeNode(wrapper, true)}>{'X'}</a>
      </header>
      <SplitSection node={wrapper}>
        <Form
          gui={gui}
          values={inputs}
          onChange={onChange}
        />
      </SplitSection>
    </article>
  );
};

export default Node;
