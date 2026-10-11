/** @jest-environment node */
const path = require('path');
const createCatalog = require('../scripts/dtsCatalog');

describe('dtsCatalog', () => {
  const { classes } = createCatalog('Sample', { entry: path.join(__dirname, 'fixtures/sample.d.ts') });
  const labels = signatures => signatures.map(({ label }) => label);

  test('keeps overloads and tells apart those with the same parameter names', () => {
    expect(labels(classes.Synth.members.play.signatures)).toEqual([
      'play(note)', 'play(note, time)', 'play(note: number)',
    ]);
  });

  test('lists only public instance members and links the parent class', () => {
    expect(Object.keys(classes.Synth.members)).toEqual(['play']);
    expect(classes.Synth.extends).toEqual(['Base']);
    expect(Object.keys(classes.Base.members)).toEqual(['volume', 'name', 'connect']);
  });

  test('only exported classes that can be created have constructors', () => {
    expect(labels(classes.Synth.constructors)).toEqual(['Synth(options)']);
    expect(classes.Base.constructors).toBeUndefined();
    expect(classes.Param.constructors).toBeUndefined();
  });

  test('describes parameters, callbacks and return types', () => {
    const [connect] = classes.Base.members.connect.signatures;
    expect(connect.returns).toBe('this');
    expect(connect.params).toEqual([
      { name: 'target', type: 'Base' },
      { name: 'output', type: 'number', optional: true },
    ]);
    expect(classes.Loop.constructors[0].params[0].callback).toEqual([{ name: 'time', type: 'Seconds' }]);
  });

  test('describes properties and follows their types', () => {
    expect(classes.Base.members.volume).toEqual({ type: 'Param' });
    expect(classes.Param.members.rampTo).toBeDefined();
    expect(classes.Loop.members.state).toEqual({ type: 'string', readonly: true });
    expect(classes.Loop.members.interval).toEqual({ type: 'Time' });
  });

  test('module functions and constants go to the "*" class, promises are unwrapped', () => {
    expect(classes['*'].members.load.signatures[0].returns).toBe('Synth');
    expect(classes['*'].members.shared).toEqual({ type: 'Synth', readonly: true });
  });
});
