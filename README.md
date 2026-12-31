<p align="center">
  <img src="public/favicon.svg" width="72" alt="">
</p>
<h1 align="center">Lagoon</h1>
<p align="center">
  A visual editor for <a href="https://mermaid.js.org">Mermaid</a> diagrams.<br>
  It runs in the browser, saves as you work, and keeps the canvas and the code in step.
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/editor-dark.png">
  <img src="docs/editor-light.png" alt="A checkout flowchart in Lagoon, with the diagram list on the left and the selected shape's text, shape and colour on the right">
</picture>

## What it does

- **Draw flowcharts by hand.** Add, connect, move, group, restyle and delete shapes on the canvas. Lagoon writes the Mermaid code and leaves your comments and formatting alone.
- **Or write the code.** The canvas follows as you type, and undo covers both.
- **Every Mermaid diagram type.** Start from any of 34, from sequence diagrams to Gantt charts.
- **Saves by itself.** Your diagrams stay in your browser. There is no account and no server.
- **Export** to PNG, SVG, a Mermaid file or a plain text drawing.
- **Light and dark**, following your computer.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
git clone https://github.com/Muzammil-Bit/lagoon.git
cd lagoon
npm install
npm run dev
```

Then open http://localhost:5173.

Diagrams are kept in that browser only, so clearing its site data deletes them. Export the ones you want to keep.

## A closer look

### Start from any type

![The gallery of diagram types, each with a small preview](docs/gallery.png)

### Canvas and code, side by side

![A sequence diagram next to its Mermaid code](docs/code.png)

### Do anything from the keyboard

![The command bar, with "data" typed and "Add database" highlighted](docs/commands.png)

### Zen mode

![A flowchart alone on the canvas, with only a small toolbar below it](docs/zen.png)

## What can be edited where

| Diagram | On the canvas | In the code |
| --- | --- | --- |
| Flowchart | Everything: add, connect, move, group, restyle, delete | Everything |
| State, class, entity relationship, use case, requirement, architecture, agent flow, JSON, mind map | Move shapes, change text | Everything |
| All other types, swimlanes included | Change text | Everything |

## Shortcuts

On Windows and Linux, use Ctrl instead of ⌘.

| Keys | What they do |
| --- | --- |
| ⌘ K | Open the command bar |
| ⌘ / | Search your diagrams (in the code, comment out a line) |
| ⌘ B | Show or hide the diagram list |
| ⌘ I | Show or hide the inspector |
| ⌘ Z, ⌘ Shift Z | Undo, redo |
| V | Select |
| R, D, O | Add a step, a decision, a start or end |
| N | Add the next step after the selected shape |
| Enter | Change the selected shape's text |
| Arrow keys | Move the selection |
| Shift and drag | Select everything in a box |
| Z | Zen mode |
| H | In zen mode, hide the controls too |

## How it works

- **The code is the diagram.** A document is Mermaid code, plus positions for shapes that were moved by hand. Mermaid draws all of it, so anything Mermaid can draw shows up as it should.
- **`src/mermaid/engine.ts`** draws. It wraps Mermaid's layouts so that shapes can be moved (`layout.ts`) and routes lines between moved shapes (`route.ts`). While `positions` is null, Mermaid arranges the diagram itself. The first drag fixes every shape in place, and "Tidy up" goes back to automatic.
- **`src/mermaid/flow-edit.ts`** makes canvas edits by changing only the affected part of a flowchart's code. Comments, styles and spacing stay as written. Its tests run hundreds of random edits.
- **`src/mermaid/text-edit.ts`** finds where a drawn text is written, for every diagram type. An edit that would break the diagram is refused.
- **`src/components/Canvas.tsx`** puts see-through React Flow shapes over Mermaid's drawing, for selecting, dragging and connecting.
- **`src/model/store.ts`** holds the open diagram, with one undo history for the canvas and the code.
- **`src/model/library.ts`** keeps the diagrams in IndexedDB. It writes 300 ms after the last change, and "Saved" shows only after the write succeeds. The address holds the open diagram's id.

Positions are saved with the diagram and are not in the code, because Mermaid's default layout has no place for them. SVG and PNG exports keep them.

The `@mermaid-js` packages are pinned to an exact version because Lagoon uses the parser's output and the layout interface directly. Run both test suites when you update them.

## Development

```sh
npm test           # code edits, drawing, saving
npm run test:e2e   # the real app in Chrome (Chrome must be installed)
npm run lint
npm run build
```

## Credits

[Mermaid](https://mermaid.js.org) draws the diagrams, [React Flow](https://reactflow.dev) runs the canvas, and [CodeMirror](https://codemirror.net) is the code editor. The look started from [unslop-dashboard](https://github.com/yasirnoori/unslop-dashboard).

## Licence

[MIT](LICENSE)
