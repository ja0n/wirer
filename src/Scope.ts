import type Node from './Node';

/** Values of one run. Each callback gets a child scope, so simultaneous ones do not mix. */
export default class Scope {
  root: Scope;
  parent?: Scope;
  cancelled = false;
  /** Set by a `break` node to leave the loop, undefined outside of a loop body. */
  ended?: boolean;
  /** Changed variables by id, only used on the root so callbacks share them. */
  variables = new Map<string, any>();
  private outputs = new Map<Node, any[]>();
  private instances = new Map<Node, Promise<any>>();

  constructor (parent?: Scope) {
    this.parent = parent;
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
  instance (node: Node, create: () => Promise<any>): Promise<any> {
    const { instances } = this.root;
    if (!instances.has(node)) instances.set(node, create());
    return instances.get(node);
  }

  /** Disposes only what the run created, never objects the library shares. */
  cancel () {
    this.root.cancelled = true;
    for (const instance of this.root.instances.values()) {
      instance.then(value => value?.dispose?.(), () => {});
    }
  }
}
