import type Wirer from './Wirer';

const LIMIT = 100;
// longer than what `Wirer.add` takes to place a node, so both are one step
const SETTLE = 20;
const TYPING = 1000;

const isObject = (value: any) => typeof value === 'object' && value !== null;

function listChanges (before: any, after: any, path = ''): string[] {
  if (before === after) return [];
  if (![before, after].some(isObject) || ![before, after].every(value => isObject(value) || value === undefined)) return [path];
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys].flatMap(key => listChanges(before?.[key], after?.[key], `${path}/${key}`));
}

/** The ids of the functions with other contents, undefined being the main flow. */
function listChangedCanvases (before: any, after: any): (string | undefined)[] {
  const read = ({ fluxgram, variables }) => JSON.stringify([fluxgram, variables]);
  const functions = after.functions.filter(saved => {
    const previous = before.functions.find(({ id }) => id === saved.id);
    return previous && read(previous) !== read(saved);
  });
  return [...read(before) === read(after) ? [] : [undefined], ...functions.map(({ id }) => id)];
}

/** Undo and redo. Changes made together are one step, and so is typing in one field. */
export default class History {
  /** The one changed last, which the keyboard acts on. */
  static latest?: History;
  private wirer: Wirer;
  private done: string[] = [];
  private undone: string[] = [];
  private present?: string;
  private timer?: ReturnType<typeof setTimeout>;
  private typing?: { path: string, time: number };

  constructor (wirer: Wirer) {
    this.wirer = wirer;
    const schedule = () => this.schedule();
    wirer.subscribe(schedule, 'flow');
    wirer.subscribe(schedule, 'variables');
    schedule();
  }

  get canUndo () { return this.done.length > 0; }
  get canRedo () { return this.undone.length > 0; }

  undo () {
    this.record();
    this.move(this.done, this.undone);
  }

  redo () {
    this.record();
    this.move(this.undone, this.done);
  }

  clear () {
    this.done = [];
    this.undone = [];
    this.present = undefined;
    this.typing = undefined;
    this.schedule();
    this.wirer.notify('history');
  }

  private schedule () {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.record(), SETTLE);
  }

  private serialize () {
    return JSON.stringify(this.wirer.toJSON());
  }

  private record () {
    clearTimeout(this.timer);
    const { present } = this;
    const next = this.serialize();
    // running a flow notifies too, without changing it
    if (next === present) return;
    this.present = next;
    if (present === undefined) return;

    const [path, ...others] = listChanges(JSON.parse(present), JSON.parse(next));
    const time = Date.now();
    const isTyping = !others.length && path === this.typing?.path && time - this.typing.time < TYPING;
    if (!isTyping) this.done = [...this.done, present].slice(-LIMIT);
    this.typing = others.length ? undefined : { path, time };
    this.undone = [];
    History.latest = this;
    this.wirer.notify('history');
  }

  private move (from: string[], to: string[]) {
    if (!from.length) return;
    to.push(this.present);
    const next = JSON.parse(from.pop());
    const changed = listChangedCanvases(JSON.parse(this.present), next);
    this.wirer.restore(next);
    // otherwise nothing would seem to happen
    if (changed.length && !changed.includes(this.wirer.shown.definition?.id)) this.wirer.open(changed[0]);
    this.present = this.serialize();
    this.typing = undefined;
    History.latest = this;
    this.wirer.notify('history');
  }
}
