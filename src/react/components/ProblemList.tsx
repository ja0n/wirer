import React from 'react';
import _throttle from 'lodash/throttle';
import Wirer from '../../Wirer';
import type Node from '../../Node';
import { ENTRY } from '../../functions';
import { fullName } from '../../variables';

function describePlace (node: Node) {
  const { definition } = node.wirer;
  return definition && node._refNode !== ENTRY ? `${fullName(node)} in ${definition.name}` : fullName(node);
}

/** Button with the number of problems. It opens the list, and each one leads to its node. */
const ProblemList = ({ canvas }: { canvas: Wirer }) => {
  const [isOpen, setOpen] = React.useState(false);
  const [problems, setProblems] = React.useState(() => canvas.listProblems());

  React.useEffect(() => {
    // loading a flow changes it many times in a row
    const update = _throttle(() => setProblems(canvas.listProblems()), 50);
    const unsubscribe = [canvas.subscribe(update, 'flow'), canvas.subscribe(update, 'variables')];
    update();
    return () => {
      unsubscribe.forEach(stop => stop());
      update.cancel();
    };
  }, [canvas]);

  const count = problems.length;
  return (
    <div className="wirer-problems">
      <button
        type="button"
        className={count ? 'has-problems' : undefined}
        aria-expanded={isOpen && count > 0}
        disabled={!count}
        onClick={() => setOpen(!isOpen)}
      >
        <span role="status">{count ? `${count} problem${count > 1 ? 's' : ''}` : 'No problems'}</span>
      </button>
      {isOpen && count > 0 && (
        <ul>
          {problems.map(({ node, message }, index) => (
            <li key={index}>
              {node
                ? <button type="button" onClick={() => { setOpen(false); canvas.showNode(node); }}><b>{describePlace(node)}</b>{message}</button>
                : message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ProblemList;
