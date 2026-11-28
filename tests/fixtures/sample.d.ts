export type Time = string | number;
export type Seconds = number;

declare abstract class Base {
  volume: Param<"decibels">;
  readonly name: string;
  private _hidden: number;
  protected internal(): void;
  connect(target: Base, output?: number): this;
}

interface SynthOptions extends Omit<{ volume: number, internal: string }, 'internal'> {
  detune: number;
}

interface Param<T> {
  value: T;
  rampTo(value: number, time?: Time): this;
}

export declare class Synth extends Base {
  constructor(options?: { volume: number });
  static getDefaults(): SynthOptions;
  private static cache: object;
  play(note: string): void;
  play(note: string, time: Time): void;
  play(note: number): void;
}

export declare class Loop extends Base {
  constructor(callback: (time: Seconds) => void, interval?: Time);
  get state(): string;
  get interval(): Time;
  set interval(value: Time);
}

interface Events { start: number; stop: string }

export { Base };
export declare function load(url: string): Promise<Synth>;
export declare const shared: Synth;
export declare function shape(wave: 'sine' | 'square', at: Time | Synth, loop: boolean, notes: string[], other: any): void;
export declare function wave(options: { type: 'sine', phase: number } | { type: 'pulse', width: number, onstop: Partial<() => void> }): void;
export declare function render(draw: () => void | Promise<void>, map: (value: number) => number, done: () => void): void;
export declare function on<K extends keyof Events, T>(event: K, value: T): void;
