import type Node from './Node';
import { isPromise } from './resumable';

export type Callback = {
  /** The library uses the value as soon as the callback returns, so nothing in it can wait. */
  immediate: boolean;
  /** Set by a `return` node, which ends the callback. */
  returned?: { value: any };
  /** A call of a function, which ends the same way. */
  isFunction?: boolean;
};

const MAX_DEPTH = 200;

/** Objects made by the nodes of one canvas, separate for each node that calls its function. */
class Place {
  node?: Node;
  parent?: Place;
  instances = new Map<Node, any>();
  private inner = new Map<Node, Place>();

  constructor (node?: Node, parent?: Place) {
    this.node = node;
    this.parent = parent;
  }

  enter (node: Node): Place {
    // a function that calls itself keeps using the same objects
    for (let place: Place = this; place; place = place.parent) {
      if (place.node === node) return place;
    }
    if (!this.inner.has(node)) this.inner.set(node, new Place(node, this));
    return this.inner.get(node);
  }
}

/** Values of one run. Each callback gets a child scope, so simultaneous ones do not mix. */
export default class Scope {
  root: Scope;
  /** The scope of the function call this belongs to, or the root. Values outside of it cannot be read. */
  frame: Scope;
  parent?: Scope;
  cancelled = false;
  callback?: Callback;
  /** Set on the root once a library was used, which can go on after the flow ends. */
  lasting = false;
  /** Set by a `break` node to leave the loop, undefined outside of a loop body. */
  ended?: boolean;
  /** Changed variables by id, only used on frames so callbacks share them. */
  variables = new Map<string, any>();
  private outputs = new Map<Node, any[]>();
  private place = new Place();
  private depth = 0;
  /** Everything to dispose, only used on the root. */
  private created: any[] = [];

  constructor (parent?: Scope, callback = parent?.callback) {
    this.parent = parent;
    this.callback = callback;
    this.root = parent?.root ?? this;
    this.frame = parent?.frame ?? this;
  }

  /** The scope for one call of a function by this node. */
  enter (node: Node, name: string) {
    const scope = new Scope(undefined, { immediate: !!this.callback?.immediate, isFunction: true });
    scope.root = this.root;
    scope.place = this.frame.place.enter(node);
    scope.depth = this.frame.depth + 1;
    if (scope.depth > MAX_DEPTH) throw new Error(`"${name}" keeps calling itself. Let it return without another call at some point.`);
    return scope;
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

  /** Shares one object per node for the whole run, or per place that calls its function. */
  instance (node: Node, create: () => any): any {
    const { instances } = this.frame.place;
    if (!instances.has(node)) {
      const instance = create();
      instances.set(node, instance);
      this.root.created.push(instance);
      // later reads get the object itself, callbacks may not be able to wait
      if (isPromise(instance)) instance.then(value => instances.set(node, value), () => {});
    }
    return instances.get(node);
  }

  /** Disposes only what the run created, never objects the library shares. */
  cancel () {
    this.root.cancelled = true;
    for (const instance of this.root.created) {
      Promise.resolve(instance).then(value => value?.dispose?.(), () => {});
    }
  }
}
