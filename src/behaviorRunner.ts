import _find from 'lodash/find';
import _get from 'lodash/get';
import Wirer from './Wirer';
import Node from './Node';
import Scope from './Scope';
import { blame } from './problems';

type Context = Record<any, any> & { scope: Scope };

async function* steps (instance: Wirer, node: Node, context: Context) {
  const getNode = instance.getNode.bind(instance)

  let step = 0;
  do {
    const refNode = instance.getNodeRef(node._refNode);
    console.debug('Step', ++step, node.toString());
    // TODO(ja0n): merge { getNode, context } into one parameter structure
    const { root } = context.scope;
    let flowPort;
    node.startStep();
    try {
      flowPort = await refNode.behavior.call(node, getNode, context);
    } catch (error) {
      const known = blame(error, node);
      if (!root.cancelled) instance.reportError(known);
      throw known;
    } finally {
      // a stopped run already cleared its nodes, and a new one may be using them
      if (!root.cancelled) node.endStep();
    }
    const nextNodeId = _get(node._ports, ['flow_out', flowPort, 'connections', 0, 'nodeId'], null);
    node = root.cancelled ? null : getNode(nextNodeId);
    if (node) {
      console.debug(`Next Step from port ${flowPort}: ${node}`);
    } else {
      console.debug('Final Step reached');
    }
    yield node;
  } while (node);
}

export async function runFrom (instance: Wirer, node: Node, context: Context) {
  if (context.scope.root.cancelled) return;
  for await (const _ of steps(instance, node, context));
}

async function* behaviorRunner (instance: Wirer, context?: Record<any, any>, scope = new Scope()) {
  const start = _find(instance._objects, { _refNode: 'start' });

  if (!start) {
    throw new Error('Start node not found')
  }

  console.debug(`Start node found: ${start}`);

  for await (const node of steps(instance, start, { ...context, scope })) {
    yield { node, context };
  }

  return { context };
}

export default behaviorRunner
