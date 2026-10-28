import React from 'react';
import NodeModel from '../../Node';
import { classNames } from '../../utils/dom';
import { WirerContext } from './Container';
import { Port } from './PortList';

/** A node small enough to need no header: a name and its output. */
const Pill = ({ wrapper, title, bgColor }: { wrapper: NodeModel, title: string, bgColor: string }) => {
  const wirer = React.useContext(WirerContext);
  const isSelected = wirer.render.lastSelected === wrapper;

  return (
    <article
      className={classNames('wirer-pill', isSelected && 'is-selected', wrapper.problem && 'has-error')}
      style={{ '--wirer-node-color': bgColor } as React.CSSProperties}
      title={wrapper.problem}
    >
      <span>{title}</span>
      {wrapper.getPorts('out').map((port, index) => <Port key={index} port={port} />)}
      <button
        type="button"
        className="wirer-node-delete"
        aria-label={`Delete ${title}`}
        onClick={() => wirer.removeNode(wrapper, true)}
      >×</button>
    </article>
  );
};

export default Pill;
