# Lagoon

A visual editor for Mermaid diagrams. It runs in the browser, saves as you work, and keeps the canvas and the code in step.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # code edits, drawing, saving
npm run test:e2e   # the real app in Chrome (Chrome must be installed)
npm run build
```

## What can be edited where

| Diagram | On the canvas | In the code |
| --- | --- | --- |
| Flowchart | Everything: add, connect, move, group, restyle, delete | Everything |
| State, class, entity relationship, use case, requirement, architecture, agent flow, JSON, mind map | Move shapes, change text | Everything |
| All other types, swimlanes included | Change text | Everything |

## Layout

The diagram list is on the left, what can be added is in a small bar over the bottom of the canvas, and the inspector on the right shows either the design of what is selected or the code. Both sides can be hidden, and Lagoon remembers that. When the design is not showing, a small bar over the selection does the same job. The look follows [unslop-dashboard](https://github.com/yasirnoori/unslop-dashboard), with its colours and sizes as variables at the top of `src/index.css`.

Command / (Ctrl / elsewhere) searches the diagram list. Command B hides and shows the list, and Command I the inspector. Z turns on zen mode, which leaves only the canvas and a small bar of tools, and H hides that bar too. Command K opens the command bar. It finds diagrams, starts a new one of any type, adds any shape, and runs everything else the app can do, with the shortcut next to each command.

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
