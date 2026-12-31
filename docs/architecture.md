# How Lagoon works

- **The code is the diagram.** A document is Mermaid code, plus positions for shapes that were moved by hand. Mermaid draws all of it, so anything Mermaid can draw shows up as it should.
- **`src/mermaid/engine.ts`** draws. It wraps Mermaid's layouts so that shapes can be moved (`layout.ts`) and routes lines between moved shapes (`route.ts`). While `positions` is null, Mermaid arranges the diagram itself. The first drag fixes every shape in place, and "Tidy up" goes back to automatic.
- **`src/mermaid/flow-edit.ts`** makes canvas edits by changing only the affected part of a flowchart's code. Comments, styles and spacing stay as written. Its tests run hundreds of random edits.
- **`src/mermaid/text-edit.ts`** finds where a drawn text is written, for every diagram type. An edit that would break the diagram is refused.
- **`src/components/Canvas.tsx`** puts see-through React Flow shapes over Mermaid's drawing, for selecting, dragging and connecting.
- **`src/model/store.ts`** holds the open diagram, with one undo history for the canvas and the code.
- **`src/model/library.ts`** keeps the diagrams in IndexedDB. It writes 300 ms after the last change, and "Saved" shows only after the write succeeds. The address holds the open diagram's id.

Positions are saved with the diagram and are not in the code, because Mermaid's default layout has no place for them. SVG and PNG exports keep them.

The `@mermaid-js` packages are pinned to an exact version because Lagoon uses the parser's output and the layout interface directly. Run both test suites when you update them.
