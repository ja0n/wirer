import Wirer from '../src/Wirer';
import fractalTree from '../stories/flows/fractal-tree.json';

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
