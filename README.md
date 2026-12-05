# Christmas Workshop

A cozy idle-collection Christmas mini-game: earn gifts every second, decorate your tree, and complete the ornament album before Christmas Day.

![Christmas Workshop gameplay](screenshots/gameplay.png)

## Features

- **Idle gift economy** — gifts accrue automatically (+1/sec base rate); tap the gift machine for extra gifts.
- **Two upgrade lines** — *Nimble Hands* raises click power, *Elf Helpers* raises the per-second rate. Each level costs more than the last (1.55× / 1.65× growth).
- **24-ornament album** — lights, baubles, candy canes, bells, snowflakes, bows, stockings, a snowman, the Bethlehem star, and more. Every ornament you buy appears at its own spot on the tree; the album tracks your completion percentage.
- **Limited holiday items** — two special ornaments (Christmas Eve Halo, Christmas Bell) are only purchasable on Dec 24–25.
- **Offline earnings** — progress keeps accruing while you are away, capped at 12 hours, and is claimed when you return.
- **Christmas countdown** — a live "days until Christmas" counter in the HUD.
- **Shareable tree card** — name your tree, then save your decorated tree as a PNG card to share.
- **Compact numbers** — large gift counts are formatted compactly (e.g. `1.2万`, `3.5亿`).
- **Autosave** — progress is saved to `localStorage` every couple of seconds and on page hide.

## Tech

- Vanilla JavaScript, no build step and no dependencies.
- HTML5 Canvas 2D rendering — every ornament is drawn procedurally in code; the game ships zero image assets.
- Game logic (`js/core.js`) is fully decoupled from rendering (`js/render.js`); a small platform adapter (`js/adapter-web.js`) handles storage, sizing, and image saving, so the same core can run on other mini-game platforms.
- Touch and mouse input, DPR-aware canvas resizing, portrait-first layout (designed at 375×667 and scaled).

## How to run

Open `index.html` in any modern browser — that is all. It also works as-is on GitHub Pages: enable Pages for this repository and visit the published URL.

## Project layout

```
index.html          Entry page (canvas + module shim)
js/core.js          Game state, economy, items, save/load
js/render.js        Canvas 2D drawing + touch interaction
js/adapter-web.js   Web platform adapter (localStorage, sizing, PNG save)
js/main.js          Bootstrap: wires adapter + core + renderer
```

## License

[MIT](LICENSE)
