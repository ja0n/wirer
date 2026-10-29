// Runs a saved flow: node scripts/run-flow.js <flow.json>
const fs = require('fs');
const path = require('path');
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

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node scripts/run-flow.js <flow.json>');
  process.exit(1);
}

console.debug = () => {};
const Wirer = require('../src/Wirer').default;
const canvas = new Wirer({});
canvas.loadJSON(JSON.parse(fs.readFileSync(file, 'utf8')));
canvas.run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
