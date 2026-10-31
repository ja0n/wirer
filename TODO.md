# TODO

Open items from the `fix/standalone-bundle` work (2026-12-24).

- [ ] **Fix `leader-line` wire positions.** Wires start about 15px right and 17px below their port when the page has a margin.
- [ ] **Cover real `leader-line` drawing.** jsdom has no SVG geometry, so the tests use a stub (`tests/leaderLineMock.js`) that only proves a line is created. Check it in a real browser with `canvas.render.internalRender = false`.

## TypeScript definitions to nodes

Catalogs are generated, regenerate them when the library is updated:

```
node scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > stories/catalogs/tone.json
node scripts/dtsCatalog.js dom --global CanvasRenderingContext2D,CanvasGradient,CanvasPattern,ImageData,TextMetrics,Path2D > src/nodes/catalogs/dom.json
```

- [ ] **Not covered by the extractor or `call`:** static methods and return values of callbacks.
- [ ] **Export library nodes properly.** `toJSON` still writes node code as strings.
