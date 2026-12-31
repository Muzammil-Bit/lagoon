<h1><img src="public/favicon.svg" width="28" alt=""> Lagoon</h1>

Lagoon is a browser-based visual editor for [Mermaid](https://mermaid.js.org) diagrams. Changes made on the canvas are written to the Mermaid code, and changes to the code are drawn on the canvas.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/editor-dark.png">
  <img src="docs/editor-light.png" alt="A flowchart open in the Lagoon editor">
</picture>

## Features

- Full visual editing of flowcharts
- Support for all 34 Mermaid diagram types, with text editing on the canvas
- Automatic saving, with undo and redo across the canvas and the code
- Export to PNG, SVG, Mermaid and plain text

Diagrams are stored locally in the browser and are not sent to a server.

## Getting started

Lagoon requires [Node.js](https://nodejs.org) 22.12 or later.

```sh
git clone https://github.com/Muzammil-Bit/lagoon.git
cd lagoon
npm install
npm run dev
```

The application is then available at http://localhost:5173.

## Development

| Command | Description |
| --- | --- |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Runs the browser tests (requires Chrome) |
| `npm run lint` | Checks the code for problems |
| `npm run build` | Creates a production build |

## Licence

Lagoon is released under the [MIT Licence](LICENSE).
