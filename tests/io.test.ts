/** @jest-environment node */
import { execFileSync } from 'child_process';
import Wirer from '../src/Wirer';

describe('console and questions', () => {
  beforeAll(() => { jest.spyOn(console, 'debug').mockImplementation(() => {}); });

  test('a saved flow asks and answers in the terminal', () => {
    const run = (input: string) => execFileSync('node', ['scripts/run-flow.js', 'stories/flows/ask-name.json'], { input }).toString();
    expect(run('Ana\n')).toBe("What's your name? Hello, Ana\n");
    expect(run('')).toBe("What's your name? Hello, \n");
  });

  test('flows saved with the old fields still work', async () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => {});
    const canvas = new Wirer();
    const ports = { in: [[], []], out: [], flow_in: [[]], flow_out: [[]] };
    canvas.loadJSON([
      { refNode: 'start', id: '1', inputs: {}, ports: { ...ports, in: [], flow_out: [[{ nodeId: '2', id: 0 }]] } },
      { refNode: 'console', id: '2', inputs: { op: 'info', value: '{"a":1}' }, ports },
    ]);
    await canvas.run();
    expect(info).toHaveBeenCalledWith({ a: 1 });
  });

  test('a browser asks with its own prompt', async () => {
    const ask = (global as any).prompt = jest.fn(() => 'Ana');
    const canvas = new Wirer();
    const node = canvas.createNode('readQuestion', { inputs: { message: 'Name?' } });
    canvas.addNode(node);
    expect(await node.getValue(null, {})).toEqual(['Ana']);
    expect(ask).toHaveBeenCalledWith('Name?');
    delete (global as any).prompt;
  });
});
