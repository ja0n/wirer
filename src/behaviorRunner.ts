import _get from 'lodash/get';
import type Wirer from './Wirer';
import type Node from './Node';
import type Scope from './Scope';
import { blame } from './problems';
import { resumable } from './resumable';

type Context = Record<any, any> & { scope: Scope };

/** Runs the node and what follows it, returns a promise only if one of them had to wait. */
export const runFrom = resumable(function* (instance: Wirer, node: Node, context: Context) {
  const getNode = instance.getNode.bind(instance)
  const { root, callback } = context.scope;

  while (node && !root.cancelled && !callback?.returned) {
    const refNode = instance.getNodeRef(node._refNode);
    // TODO(ja0n): merge { getNode, context } into one parameter structure
    let flowPort;
    node.startStep();
    try {
      flowPort = yield refNode.behavior.call(node, getNode, context);
    } catch (error) {
      const known = blame(error, node);
      if (!root.cancelled) instance.reportError(known);
      throw known;
    } finally {
      // a stopped run already cleared its nodes, and a new one may be using them
      if (!root.cancelled) node.endStep();
    }
    node = getNode(_get(node._ports, ['flow_out', flowPort, 'connections', 0, 'nodeId'], null));
  }
});
