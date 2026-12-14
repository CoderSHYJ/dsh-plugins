# Mermaid renderer

Renders ` ```mermaid ` fenced code blocks anywhere in the conversation into
interactive SVG diagram cards.

## Features

- **Auto-render** — scans the conversation DOM and replaces every
  ` ```mermaid ` block with a rendered diagram. New messages are picked up
  automatically.
- **Chart / source toggle** — one click to switch between the rendered diagram
  and the raw source; copy button on source view.
- **Inline zoom** — continuous zoom in/out buttons on each card.
- **Full-screen viewer** — open any diagram in a large overlay with mouse-wheel
  zoom, drag-to-pan, fit-to-width, and open-in-new-tab.
- **Beautified defaults** — built-in font-size, spacing, curve, and color
  defaults so AI-generated diagrams look consistent.
- **Clean teardown** — pure DOM post-processing; disabling the plugin restores
  the original code blocks.

## How it works

The plugin dynamically loads Mermaid 10 from jsDelivr CDN on first use, then
uses a `MutationObserver` to detect new ` ```mermaid ` code blocks rendered by
the conversation markdown layer and replaces them in place.
