# Changelog

## 0.2.0

Flows saved with 0.1.0 still load, and nodes you registered yourself keep working.

### What you need to change

- **Import the stylesheet:** `import 'wirer/dist/wirer.css'`. The styles are no longer in the JavaScript.
- **Use React 17, 18 or 19.** Wirer now uses the React of your app instead of installing its own.
- **Update your theme.** Nodes, ports and wires look different and have new class names, such as `wirer-node-header` instead of `node__header`. Colours and fonts are CSS variables, see "Styling" in the README. `canvas.render.themeStyles` starts empty and only holds what you override.
- **`leader-line` is gone,** and with it `canvas.render.internalRender` and the `Line` component. `wirePath` sets the shape of the wires: `curve`, `straight` or `grid`.
- **`toJSON()` no longer includes `refNode`,** the code of the nodes. It returns `fluxgram`, `variables` and `functions`. Pass all of it to `loadJSON`, `fluxgram` alone leaves out the variables and functions.
- **Wires between types that clearly do not match are refused** while drawing. Saved flows are not checked.
- **The package only has the built library,** without `src`, `examples` and `stories`.

### New

- **Editor:** `Editor` adds a list of nodes, search, a run button, zoom, problems and details around the canvas.
- **Language:** variables, constants, named outputs, functions, lists, objects, loops, logic and maths.
- **Libraries:** nodes for any library with TypeScript definitions, such as Tone.js or the Canvas API, through `registerLibrary` and `scripts/dtsCatalog.js`.
- **Editing:** undo and redo, selecting several nodes, copy, paste and duplicate, moving wires, naming nodes, and `Tidy up` to line up a flow.
- **Running:** the current nodes and wires are marked, errors show on their node, and hovering a port shows its last value.
- **Node.js:** `require('wirer')` works, so flows can run without a browser.
