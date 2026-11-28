/** @jest-environment node */
const path = require('path');
const createCatalog = require('../scripts/dtsCatalog');

describe('dtsCatalog', () => {
  const { classes, fields } = createCatalog('Sample', { entry: path.join(__dirname, 'fixtures/sample.d.ts') });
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
      { name: 'target', type: 'Base', types: ['object'] },
      { name: 'output', type: 'number', types: ['number'], optional: true },
    ]);
    expect(classes.Loop.constructors[0].params[0].callback).toEqual([{ name: 'time', type: 'Seconds', types: ['number'] }]);
  });

  test('describes properties and follows their types', () => {
    expect(classes.Base.members.volume).toEqual({ type: 'Param', types: ['object'] });
    expect(classes.Param.members.rampTo).toBeDefined();
    expect(classes.Loop.members.state).toEqual({ type: 'string', types: ['text'], readonly: true });
    expect(classes.Loop.members.interval).toEqual({ type: 'Time', types: ['text', 'number'] });
  });

  test('module functions and constants go to the "*" class, promises are unwrapped', () => {
    expect(classes['*'].members.load.signatures[0].returns).toBe('Synth');
    expect(classes['*'].members.shared).toEqual({ type: 'Synth', types: ['object'], readonly: true });
  });

  test('lists the values a parameter accepts', () => {
    const { params, returnTypes } = classes['*'].members.shape.signatures[0];
    expect(params.map(({ types }) => types)).toEqual([['text'], ['text', 'number', 'object'], ['boolean'], ['list'], ['unknown']]);
    expect(params[0].options).toEqual(['sine', 'square']);
    expect(params[2].options).toBeUndefined();
    expect(returnTypes).toEqual([]);
  });

  test('lists the names a generic parameter is limited to', () => {
    const { params: [event, value] } = classes['*'].members.on.signatures[0];
    expect(event).toMatchObject({ types: ['text'], options: ['start', 'stop'] });
    expect(value).toEqual({ name: 'value', type: 'T', types: ['unknown'] });
  });

  test('static members go to the "*" class after the module\'s own', () => {
    const names = Object.keys(classes['*'].members);
    expect(names[names.length - 1]).toBe('Synth.getDefaults');
    expect(names).not.toContain('Synth.cache');
    const [signature] = classes['*'].members['Synth.getDefaults'].signatures;
    expect(signature).toMatchObject({ label: 'Synth.getDefaults()', returns: 'SynthOptions' });
    expect(Object.keys(classes.SynthOptions.members)).toEqual(['volume', 'detune']);
  });

  test('says what a callback returns', () => {
    const { params } = classes['*'].members.render.signatures[0];
    expect(params.map(({ callbackReturns }) => callbackReturns))
      .toEqual([{ types: [], async: true }, { types: ['number'], async: undefined }, undefined]);
  });

  test('lists the fields of an options object, but not of classes', () => {
    const [options] = classes.Synth.constructors[0].params;
    expect(fields[options.fields]).toEqual([{ name: 'volume', type: 'number', types: ['number'] }]);
    const { params: [target] } = classes.Base.members.connect.signatures[0];
    expect(target.fields).toBeUndefined();
  });

  test('merges the alternatives of an options object', () => {
    const [options] = classes['*'].members.wave.signatures[0].params;
    expect(fields[options.fields].map(({ name, options }) => [name, options]))
      .toEqual([['type', ['sine', 'pulse']], ['phase', undefined], ['width', undefined]]);
  });
});

test('reads globals of the language and the browser together', () => {
  const { classes } = createCatalog('page', { globals: ['Math', 'CanvasPathDrawingStyles'] });
  expect(classes.Math.members.max.signatures[0].returnTypes).toEqual(['number']);
  expect(classes.CanvasPathDrawingStyles.members.getLineDash.signatures[0].returnTypes).toEqual(['list']);
});
