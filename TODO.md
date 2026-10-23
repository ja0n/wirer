# TODO

Open items from the `fix/standalone-bundle` work (2026-12-24).

- [ ] **Bring back the Node.js nodes.** `console` and `readQuestion` are commented out in `src/Wirer.ts`, so saved flows that use them fail to load, including for npm users. Load them only outside the browser bundle.
- [ ] **Sort out the untracked files.**
  - Type extraction experiments: `dtsParser.*`, `scripts/`, `ts-types-test.js`, and their empty outputs `classes.json` and `lib.dom.d.ts.js`
  - Unused components: `DetailedNode.tsx`, `GridContainer.tsx`
  - `tests/leader-line.test.js`: duplicate of the tracked `.tsx` test
  - Not reviewed: `ask-name.json`, `bun.lockb`, `interface_proposal.jpeg`, `mandelbrot.py`, `plot.py`, `output.png`, `__pycache__/`
- [ ] **Remove the unused enzyme packages.** Nothing appears to use `jest-enzyme` or `jest-environment-enzyme` since Jest moved to `jsdom`. Uninstall both, then rerun the tests and `tsc`. Keep `enzyme` and its React 17 adapter, which the tests use.
- [ ] **Fix `leader-line` wire positions.** Wires start about 15px right and 17px below their port when the page has a margin.
- [ ] **Cover real `leader-line` drawing.** jsdom has no SVG geometry, so the tests use a stub (`tests/leaderLineMock.js`) that only proves a line is created. Check it in a real browser with `canvas.render.internalRender = false`.

## TypeScript definitions to nodes

Catalogs are generated, regenerate them when the library is updated:

```
node scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > stories/catalogs/tone.json
node scripts/dtsCatalog.js dom --global CanvasRenderingContext2D,CanvasGradient,CanvasPattern,ImageData,TextMetrics,Path2D > src/nodes/catalogs/dom.json
```

- [ ] **Type values directly on a parameter.** Every argument needs its own `SourceNumber` / `SourceString` node today.
- [ ] **Edit options objects.** `new Synth(options)` works only with the defaults, there is no node that builds an object or an array. `Sequence`, `Part` and `Sampler` need this.
- [ ] **Search in the class dropdown.** `new` lists every constructor of every library.
- [ ] **Show port names on the node.** They only show on hover.
- [ ] **Reject wires between incompatible types.** Types only drive the dropdowns.
- [ ] **Not covered by the extractor or `call`:** static methods, more than one value for `...rest` parameters, and return values of callbacks.
- [ ] **Export library nodes properly.** `toJSON` still writes node code as strings, and `Operation` still uses `eval`.

### Lower priority

- [ ] **Remove dead code in `scripts/dtsCatalog.js`.** `CLASS_LIKE` is never used, and the `startsWith('__')` check in `serializeClass` is redundant because `isHidden` already skips names starting with `_`. Regenerate both catalogs afterwards, they should not change.
- [ ] **Remove `styled-components`.** Only the untracked `GridContainer.tsx` still imports it.
