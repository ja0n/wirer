// Runs a saved flow: node scripts/run-flow.js <flow.json> [drawing.svg]
const fs = require('fs');
const path = require('path');
const escape = require('lodash/escape');
const ts = require('typescript');

const source = path.join(__dirname, '../src');
const compilerOptions = {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2021,
  jsx: ts.JsxEmit.React,
  esModuleInterop: true,
};
const loadScript = require.extensions['.js'];

for (const extension of ['.ts', '.tsx', '.js']) {
  require.extensions[extension] = (module, fileName) => {
    if (!fileName.startsWith(source)) return loadScript(module, fileName);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), { compilerOptions, fileName });
    module._compile(outputText, fileName);
  };
}

/** Stands in for the context of a canvas, for flows that draw with rectangles only. */
function createDrawing () {
  const rects = [];
  let width = 0;
  let height = 0;
  return {
    fillStyle: '#000',
    fillRect (x, y, w, h) {
      width = Math.max(width, x + w);
      height = Math.max(height, y + h);
      const attributes = Object.entries({ x, y, width: w, height: h, fill: this.fillStyle });
      rects.push(`<rect ${attributes.map(([name, value]) => `${name}="${escape(value)}"`).join(' ')}/>`);
    },
    // without crisp edges, thin lines show between the rectangles
    toSVG: () => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" shape-rendering="crispEdges">\n${rects.join('\n')}\n</svg>\n`,
  };
}

const [file, output] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node scripts/run-flow.js <flow.json> [drawing.svg]');
  process.exit(1);
}

console.debug = () => {};
const Wirer = require('../src/Wirer').default;
const canvas = new Wirer({});
canvas.loadJSON(JSON.parse(fs.readFileSync(file, 'utf8')));
const ctx = output && createDrawing();
canvas.run({ ctx }).then(() => {
  if (output) fs.writeFileSync(output, ctx.toSVG());
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
