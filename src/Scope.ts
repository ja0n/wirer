import type Node from './Node';
import { isPromise } from './resumable';

export type Callback = {
  /** The library uses the value as soon as the callback returns, so nothing in it can wait. */
  immediate: boolean;
  /** Set by a `return` node, which ends the callback. */
  returned?: { value: any };
};

/** Values of one run. Each callback gets a child scope, so simultaneous ones do not mix. */
export default class Scope {
  root: Scope;
  parent?: Scope;
  cancelled = false;
  callback?: Callback;
  /** Set on the root once a library was used, which can go on after the flow ends. */
  lasting = false;
  /** Set by a `break` node to leave the loop, undefined outside of a loop body. */
  ended?: boolean;
  /** Changed variables by id, only used on the root so callbacks share them. */
  variables = new Map<string, any>();
  private outputs = new Map<Node, any[]>();
  private instances = new Map<Node, any>();

  constructor (parent?: Scope, callback = parent?.callback) {
    this.parent = parent;
    this.callback = callback;
    this.root = parent?.root ?? this;
  }

  has (node: Node, id: string | number): boolean {
    return id in (this.outputs.get(node) ?? []) || !!this.parent?.has(node, id);
  }

  get (node: Node, id: string | number): any {
    const outputs = this.outputs.get(node) ?? [];
    return id in outputs ? outputs[id] : this.parent?.get(node, id);
  }

  set (node: Node, id: number, value: any) {
    node.remember(id, value);
    const outputs = this.outputs.get(node) ?? [];
    outputs[id] = value;
    this.outputs.set(node, outputs);
  }

  /** Shares one object per node for the whole run. */
  instance (node: Node, create: () => any): any {
    const { instances } = this.root;
    if (!instances.has(node)) {
      const instance = create();
      instances.set(node, instance);
      // later reads get the object itself, callbacks may not be able to wait
      if (isPromise(instance)) instance.then(value => instances.set(node, value), () => {});
    }
    return instances.get(node);
  }

  /** Disposes only what the run created, never objects the library shares. */
  cancel () {
    this.root.cancelled = true;
    for (const instance of this.root.instances.values()) {
      Promise.resolve(instance).then(value => value?.dispose?.(), () => {});
    }
  }
}
