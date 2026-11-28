import Wirer from '../src/Wirer';
import pageCatalog from '../stories/catalogs/page.json';
import toneCatalog from '../stories/catalogs/tone.json';
import beatMachine from '../stories/flows/beat-machine.json';
import fractalTree from '../stories/flows/fractal-tree.json';
import mandelbrot from '../stories/flows/mandelbrot.json';
import page from '../stories/flows/page.json';

test('the fractal tree draws every branch and puts the canvas back', async () => {
  jest.useFakeTimers();
  const canvas = new Wirer();
  canvas.loadJSON(fractalTree);
  const { id } = canvas.variables.find(({ name }) => name === 'shrink');
  canvas.updateVariable(id, { value: 0.5 });
  const ctx = { fillRect: jest.fn(), translate: jest.fn(), rotate: jest.fn(), save: jest.fn(), restore: jest.fn() };

  let isDone = false;
  const run = canvas.run({ ctx }).then(() => { isDone = true; });
  while (!isDone) {
    jest.runOnlyPendingTimers();
    await Promise.resolve();
  }
  await run;
  jest.useRealTimers();

  // lengths 100, 50, 25 and 12.5
  expect(ctx.fillRect).toHaveBeenCalledTimes(1 + 2 + 4 + 8);
  expect(ctx.restore).toHaveBeenCalledTimes(ctx.save.mock.calls.length);
  expect(canvas.listProblems()).toEqual([]);
});

test('the beat machine plays and draws one step of each list, and edits count while it plays', async () => {
  const played = [];
  let onStep: (time: number, step: number) => void;
  let onDraw: () => void;
  const instrument = (name: string) => class {
    toDestination () { return this; }
    triggerAttackRelease (...args: any[]) { played.push([name, ...args]); }
  };
  const canvas = new Wirer();
  canvas.registerLibrary('Tone', toneCatalog, {
    start: jest.fn(),
    getTransport: () => ({ start: jest.fn() }),
    getDraw: () => ({ schedule: callback => { onDraw = callback; } }),
    MembraneSynth: instrument('kick'),
    NoiseSynth: instrument('hat'),
    Synth: instrument('tune'),
    Sequence: class {
      constructor (callback) { onStep = callback; }
      start () { return this; }
    },
  });
  canvas.loadJSON(beatMachine);
  const ctx = { clearRect: jest.fn(), fillRect: jest.fn(), fillText: jest.fn() };
  // loops pause when they take long, which a busy computer does in the middle of a drawing
  const clock = jest.spyOn(Date, 'now').mockReturnValue(0);
  await canvas.run({ ctx });

  onStep(0.5, 3);
  expect(played).toEqual([['kick', 'C1', '8n', 0.5, 0.6], ['hat', '16n', 0.5, 0.6], ['tune', 'C5', '16n', 0.5, 0.3]]);
  onDraw();
  // the mark behind the step, and a bar for each beat of both drums
  expect(ctx.fillRect).toHaveBeenCalledTimes(1 + 8 + 8);
  expect(ctx.fillText).toHaveBeenCalledTimes(8);

  const kick = canvas.nodes.find(({ _refNode, inputs }) => _refNode === 'list' && inputs.args[3] === 0.6);
  kick.setArg('3', 0);
  onStep(1, 3);
  expect(played[3]).toEqual(['kick', 'C1', '8n', 1, 0]);
  clock.mockRestore();
  expect(canvas.listProblems()).toEqual([]);
});

test('the Mandelbrot set is black where the numbers stay small', async () => {
  const canvas = new Wirer();
  canvas.loadJSON(mandelbrot);
  const { id } = canvas.variables.find(({ name }) => name === 'size');
  canvas.updateVariable(id, { value: 46 });
  const colors = new Map<string, string>();
  const ctx = {
    fillStyle: '',
    fillRect (x: number, y: number) { colors.set(`${x} ${y}`, this.fillStyle); },
  };
  await canvas.run({ ctx });

  expect(colors.size).toBe(10 * 7);
  // -0.2 - 0.1i is inside, and -2 - i leaves after one step
  expect(colors.get('276 138')).toBe('hsl(225 80% 0%)');
  expect(colors.get('0 0')).toBe(`hsl(225 80% ${100 - Math.sqrt(1 / 40) * 100}%)`);
  expect(canvas.listProblems()).toEqual([]);
});

test('the page greets on a click and on typing, until the run is stopped', async () => {
  const canvas = new Wirer();
  canvas.registerLibrary('page', pageCatalog);
  canvas.loadJSON(page);
  const [button, field, message] = ['button', 'input', 'p'].map(name => document.createElement(name)) as [HTMLElement, HTMLInputElement, HTMLElement];
  field.value = 'Ada';
  await canvas.run({ button, field, message });

  button.click();
  button.click();
  expect(message.textContent).toBe('Hello, Ada! Clicks: 2');
  field.value = 'Grace';
  field.dispatchEvent(new Event('input'));
  expect(message.textContent).toBe('Hello, Grace! Clicks: 2');

  canvas.reset();
  button.click();
  expect(message.textContent).toBe('Hello, Grace! Clicks: 2');
  expect(canvas.listProblems()).toEqual([]);
});
