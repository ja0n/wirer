/** @jest-environment node */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import Wirer from '../src/Wirer';
import mandelbrot from '../stories/flows/mandelbrot.json';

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

test('a drawing made without a browser is saved as SVG', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wirer-'));
  const [flow, drawing] = ['flow.json', 'drawing.svg'].map(name => path.join(directory, name));
  const variables = mandelbrot.variables.map(variable => variable.name === 'size' ? { ...variable, value: 46 } : variable);
  fs.writeFileSync(flow, JSON.stringify({ ...mandelbrot, variables }));
  execFileSync('node', ['scripts/run-flow.js', flow, drawing]);
  const svg = fs.readFileSync(drawing, 'utf8');
  [flow, drawing].forEach(file => fs.unlinkSync(file));
  fs.rmdirSync(directory);

  expect(svg.match(/<rect /g)).toHaveLength(10 * 7);
  expect(svg).toContain('<rect x="276" y="138" width="46" height="46" fill="hsl(225 80% 0%)"/>');
});
