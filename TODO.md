# TODO

## TypeScript definitions to nodes

Catalogs are generated, regenerate them when the library is updated:

```
node scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > stories/catalogs/tone.json
node scripts/dtsCatalog.js dom --global CanvasRenderingContext2D,CanvasGradient,CanvasPattern,ImageData,TextMetrics,Path2D > src/nodes/catalogs/dom.json
node scripts/dtsCatalog.js page --global HTMLButtonElement,HTMLInputElement > stories/catalogs/page.json
```
