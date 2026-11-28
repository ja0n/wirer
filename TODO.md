# TODO

Open items from the `fix/standalone-bundle` work (2026-12-24).

- [ ] **Cover real `leader-line` drawing.** jsdom has no SVG geometry, so the tests use a stub (`tests/leaderLineMock.js`) that only proves a line is created. Positions were checked by hand in Chrome, an automated check needs a real browser and `canvas.render.internalRender = false`.

## TypeScript definitions to nodes

Catalogs are generated, regenerate them when the library is updated:

```
node scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > stories/catalogs/tone.json
node scripts/dtsCatalog.js dom --global CanvasRenderingContext2D,CanvasGradient,CanvasPattern,ImageData,TextMetrics,Path2D > src/nodes/catalogs/dom.json
node scripts/dtsCatalog.js page --global HTMLButtonElement,HTMLInputElement > stories/catalogs/page.json
```
