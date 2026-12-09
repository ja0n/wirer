# Wirer

> a flow/node based UI framework for React and JavaScript

![A function made of nodes draws a tree, with the running nodes outlined](preview/fractal-tree.gif)

## Introduction
**Wirer** is a generalist approach for building user interfaces around the idea of connectable nodes. **Wirer** allows you to customize the UI to better fit your needs via **React** components. You can also create and register your own nodes to achieve the goals of your application and let your users play with it.

The **Runner** works both on browser and on Node.js.

## Installing
```
> npm install wirer react react-dom
```
It works with React 17, 18 and 19. The runner also works without a page: `const { default: Wirer } = require('wirer')`.

To use a library in your flows, turn its type definitions into a catalog for `registerLibrary`. This needs `typescript`:
```
> node node_modules/wirer/scripts/dtsCatalog.js Tone node_modules/tone/build/esm/index.d.ts > tone.json
```

## Examples
Some examples using **Wirer**:
### Alert
Build the flow to `alert()` a message

[See live](http://ja0n.github.io/wirer/?path=/story/examples--alert)

### Fractal tree
A function that calls itself draws a tree on a canvas. Run `npm run storybook` to try it, under Demos

### Beat machine
Lists of beats and notes that play with Tone.js, drawn in time with the music. Change them while it plays. Also under Demos

### Mandelbrot
The set drawn pixel by pixel, with the algorithm itself made of nodes. Also under Demos

### Wire up a page
A button, a text field and a counter that work through the flow, with nothing but the browser's own events. Also under Demos

### Dumb Box
Build the flow to guide a box to the target in a minigame

[See live](http://ja0n.github.io/wirer/?path=/story/examples--dumb-box)

## Styling
Import the stylesheet once (the browser bundle already includes it):
```js
import 'wirer/dist/wirer.css';
```

Colours and fonts are CSS variables on `.wirer`, such as `--wirer-bench`, `--wirer-ink` and `--wirer-font`. `--wirer-active` marks what runs, is focused or is the main button, `--wirer-flow` the flow ports and wires, and `--wirer-cable` outlines the wires. The parts have stable class names: `wirer-canvas`, `wirer-node`, `wirer-node-header`, `wirer-port`, `wirer-input` and `wirer-wire`.
```css
.wirer { --wirer-bench: #fff; }
.wirer-node { border-radius: 4px; }
```

### Tailwind CSS
Wirer does not need Tailwind, but works with version 4. The styles live in a `wirer` cascade layer, so declare its place before importing Tailwind:
```css
@layer theme, base, wirer, components, utilities;
@import 'tailwindcss';
@import 'wirer/dist/wirer.css';
```
Utilities then win over the defaults, both on your own nodes (`renderNode`) and on Wirer's parts: `<Container className="[--wirer-bench:var(--color-sky-50)]" />`.

## Editor

`Editor` is a `Container` with a list of nodes to add, search and run buttons. It takes the same props:

```jsx
import { Editor } from 'wirer/dist/react/components';

<Editor width={960} height={600} onLoad={canvas => canvas.registerLibrary('Tone', catalog, Tone)} />
```

The parts also work on their own. `QuickAdd` opens a search on a double click, on a wire dropped on empty space and on a node's method name: `<Container><QuickAdd /></Container>`. `Palette` is the sidebar: `<Palette canvas={canvas} />`.

Without a `width` and `height` it fills its parent, which then needs a height. The wheel zooms towards the mouse, and `canvas.render.fit()` shows every node. A `Container` with a `canvas` shows that canvas instead of creating one, so it can be unmounted and shown again.

What a flow should reach on your page goes in `onRun`. It is called before each run, and `context value` nodes read what it returns by name: `onRun={() => ({ ctx: element.getContext('2d') })}`. `onStop` is called after a run is stopped.

### Variables

Variables are declared in the editor's right panel, or on their own with `<VariablesPanel canvas={canvas} />`. They go back to their starting value on every run, and callbacks share them. Constants cannot be set. Right-click an output to give it a name and read it anywhere without a wire.

`canvas.toJSON()` includes them. Pass the whole result to `canvas.loadJSON()`; a bare list of nodes, `toJSON().fluxgram`, still loads but has no variables.

### Functions

A function is a group of nodes used like one node, in as many places as you need. Select some nodes and press Ctrl+G, or start with `New function`. Double-click its node to open it: what comes in is on the left, `return` is on the right. Changes apply everywhere it is used.

- Drop a wire on `+ input` or `+ output` to add one with the same name and type, or use the Details panel.
- A function that runs as a step continues the flow when it reaches `return`. The other kind has no flow, and computes its value each time one is read.
- Its own variables start over on each call, those of the main flow are shared.
- An object made with `new` is made once for each place the function is used, with the inputs of the first call.

From code, use `canvas.makeFunction(nodes)`, `canvas.addFunction({ name, inputs, outputs })`, `canvas.updateFunction(id, changes)` and `canvas.open(id)`. `canvas.toJSON()` includes the functions.

### Lists, objects and loops

An `Object` node suggests the fields of the parameter it is connected to. Indexes start at 0, on lists and in loops. Loops run what is connected to `each time` for every pass and wait for it to finish, then continue on `done`. A pass ends where its flow ends, so to skip the rest of one, leave a branch of an `If` unconnected. `break loop` leaves the loop and continues on `done`.

### Naming nodes

Double-click the title of a node to name it, or reach it with Tab and press Enter, and leave the name empty to get the title back. The name is saved and copied with the node. From code, it is the input `nodeName`.

### Selecting and copying

Shift+click adds a node to the selection or takes it out, and Shift+drag on the canvas selects an area. Ctrl+A selects everything. Dragging and Delete act on all selected nodes. Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+D copy, cut, paste and duplicate them with the wires between them, also from one canvas to another. From code, use `canvas.render.select(nodes)`, `canvas.copyNodes()` and `canvas.pasteNodes(flow)`.

### Tidying up

`Tidy up`, next to the zoom, lines up the nodes from left to right: steps in one line, branches below in the order of their ports, and values below the steps that use them. With several nodes selected it only moves those, and they can end up on top of others. From code, use `canvas.arrange()` or `canvas.arrange(nodes)`. The nodes have to be drawn first, because it goes by their size.

### Undo and redo

Ctrl+Z undoes and Ctrl+Shift+Z or Ctrl+Y redoes, as do the editor's buttons, `canvas.history.undo()` and `canvas.history.redo()`. It covers nodes, wires, values and variables, but not moving or zooming the view. A running flow goes on. Loading a flow starts a new history.

### Callbacks and static members

A callback of a library function is a flow output of its node. When the library uses what the callback gives back, the output says so, as in `on mapping: return number`. End that flow with a `return to callback` node. A value the library needs right away cannot come from a flow that waits, for example with `delay`.

Static members are found by searching for their class, such as `Tone.ToneAudioBuffer.fromUrl`.

### Problems

While a flow runs, its current node is outlined and the wires into it move. An error is shown on the node that caused it, and `canvas.run()` still rejects with it. `canvas.listProblems()` returns those and the inputs that still need a value, the editor lists them in its toolbar. That includes nodes whose library is not registered: register it with `canvas.registerLibrary()` before loading the flow. Hover a port to see its last value.

### Wires and types

A port with a white hole is free, a solid one has a wire. Drag from a port that has no room left to move that end of its wire: drop it on another port, or on empty space to remove it. Escape puts it back. Hover a port to see where its wires go.

`wirePath` sets the shape of the wires: `<Editor wirePath="grid" />`. `curve` is the default, `straight` goes directly, and `grid` uses right angles, which suits a flow lined up with `Tidy up`.

While a wire is drawn, ports it cannot go to are faded and refuse it. Only types that clearly do not match are refused. Saved flows and wires made from code are not checked.

## Node Runner
You can execute the flow `.json` file with the script below:
```
> node scripts/run-flow.js ./stories/flows/ask-name.json
What's your name? Ana
Hello, Ana
```

Flows that draw work too, as long as they only use `fillRect` and `fillStyle`. This saves the Mandelbrot demo as a picture:
```
> node scripts/run-flow.js ./stories/flows/mandelbrot.json mandelbrot.svg
```

## Features
Apart from handling all node dragging interactions, **Wirer** offers the following features:
- [Zoom In and Out](http://ja0n.github.io/wirer/?path=/story/features--zoom)
- [Offset System](http://ja0n.github.io/wirer/?path=/story/features--recenter)
