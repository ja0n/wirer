# TODO

Open items from the `fix/standalone-bundle` work (2026-12-24).

- [ ] **Bring back the Node.js nodes.** `console` and `readQuestion` are commented out in `src/Wirer.ts`, so saved flows that use them fail to load, including for npm users. Load them only outside the browser bundle.
- [ ] **Sort out the untracked files.**
  - Type extraction experiments: `dtsParser.*`, `scripts/`, `ts-types-test.js`, and their empty outputs `classes.json` and `lib.dom.d.ts.js`
  - Unused components: `DetailedNode.tsx`, `GridContainer.tsx`
  - `tests/leader-line.test.js`: duplicate of the tracked `.tsx` test
  - Not reviewed: `ask-name.json`, `bun.lockb`, `interface_proposal.jpeg`, `mandelbrot.py`, `plot.py`, `output.png`, `__pycache__/`
- [ ] **Remove the unused enzyme packages.** Nothing appears to use `jest-enzyme` or `jest-environment-enzyme` since Jest moved to `jsdom`. Uninstall both, then rerun the tests and `tsc`. Keep `enzyme` and its React 17 adapter, which the tests use.
- [ ] **Leave a loop early.** `repeat` and `for each` always run every pass, only the condition of `repeat while` can end a loop. Needs something like a `break` node, and maybe one to skip to the next pass.
- [ ] **Fix `leader-line` wire positions.** Wires start about 15px right and 17px below their port when the page has a margin.
- [ ] **Cover real `leader-line` drawing.** jsdom has no SVG geometry, so the tests use a stub (`tests/leaderLineMock.js`) that only proves a line is created. Check it in a real browser with `canvas.render.internalRender = false`.

## TypeScript definitions to nodes

Catalogs are generated, regenerate them when the library is updated:

```
node scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > stories/catalogs/tone.json
node scripts/dtsCatalog.js dom --global CanvasRenderingContext2D,CanvasGradient,CanvasPattern,ImageData,TextMetrics,Path2D > src/nodes/catalogs/dom.json
```

- [ ] **Reject wires between incompatible types.** Types only drive the dropdowns.
- [ ] **Not covered by the extractor or `call`:** static methods and return values of callbacks.
- [ ] **Export library nodes properly.** `toJSON` still writes node code as strings.

### Lower priority

- [ ] **Remove `styled-components`.** Only the untracked `GridContainer.tsx` still imports it.
