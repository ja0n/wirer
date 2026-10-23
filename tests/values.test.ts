import Wirer from '../src/Wirer';
import { getShownType, parseValue } from '../src/values';

const param = (name, types, extra = {}) => ({ name, type: 'any', types, ...extra });
const catalog = {
  name: 'Fake',
  classes: {
    '*': { extends: [], members: {
      play: { signatures: [{
        label: 'play(note, time, loop)',
        params: [param('note', ['text', 'number']), param('time', ['number'], { optional: true }), param('loop', ['boolean'])],
        returns: 'void',
        returnTypes: [],
      }] },
    } },
  },
};

function setup () {
  const play = jest.fn();
  const canvas = new Wirer();
  canvas.registerLibrary('Fake', catalog, { play });
  const add = (name, inputs = {}) => {
    const node = canvas.createNode(name, { inputs });
    canvas.addNode(node);
    return node;
  };
  const lib = add('lib', { library: 'Fake' });
  const call = add('call', { type: 'Fake.*', member: 'play(note, time, loop)' });
  canvas.render.sealOrDiscard(lib.getPort('out', 0), call.getPort('in', 0));
  canvas.render.sealOrDiscard(canvas.nodes[0].getPort('flow_out', 0), call.getPort('flow_in', 0));
  return { canvas, call, add, play };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('typed values', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test.each([
    ['4n', ['text', 'number'], undefined, '4n'],
    ['0.5', ['text', 'number'], undefined, 0.5],
    ['5', ['text', 'number'], 'text', '5'],
    ['5', ['text'], undefined, '5'],
    ['4n', ['text', 'number'], 'number', undefined],
    [' ', ['text', 'number'], undefined, ' '],
    ['false', ['boolean'], undefined, false],
    ['', ['text'], undefined, undefined],
  ])('reads %j for %j with %s picked as %j', (text, typeable: any, picked: any, expected) => {
    expect(parseValue(text, typeable, picked)).toBe(expected);
  });

  test('are passed to the call, keep their position and give way to a wire', async () => {
    const { canvas, call, add, play } = setup();
    call.setArg('note', 'C4');
    canvas.run();
    await settle();
    expect(play.mock.calls).toEqual([['C4']]);

    call.setArg('loop', false);
    const number = add('SourceNumber', { number: 3 });
    canvas.render.sealOrDiscard(number.getPort('out', 0), call.getPort('in', 1));
    canvas.run();
    await settle();
    expect(play.mock.calls[1]).toEqual([3, undefined, false]);
  });

  test('are saved with the flow, with the picked type', () => {
    const { canvas, call } = setup();
    expect(getShownType(call.getPort('in', 1))).toBe('text');
    call.setArg('note', 5);
    expect(getShownType(call.getPort('in', 1))).toBe('number');
    call.setArgType('note', 'text');
    call.setArg('note', '5');

    canvas.loadJSON(JSON.parse(JSON.stringify(canvas.toJSON().fluxgram)));
    const loaded = canvas.nodes.find(node => node._refNode === 'call');
    expect(loaded.getArg(1)).toBe('5');
    expect(getShownType(loaded.getPort('in', 1))).toBe('text');
  });

  test('delays saved before typed values still load', () => {
    expect(setup().add('delay', { value: 300 }).getArg(0)).toBe(300);
  });
});
