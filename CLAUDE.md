# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`pinballpin` is a single-screen neon pinball game built on **BLIT386**, a palette-first 2D pixel engine that draws to a `<canvas>` (WebGPU when available, Canvas 2D fallback otherwise). The entire game lives in one file: `src/game.ts` (~1170 lines). Tooling is Vite + TypeScript + Biome.

## Commands

```bash
npm run dev          # start dev server with HMR, opens browser (the everyday command)
npm run build        # produce static site in dist/ (deployable anywhere, no server)
npm run preview      # serve the built dist/
npm run typecheck    # tsc --noEmit — the real correctness gate (see below)
npm run lint         # biome lint
npm run format       # biome format --write
```

There is **no test suite**. Verification = `npm run typecheck` plus running the game in the browser.

`npx blit doctor` checks the setup; `npx blit upgrade` updates the engine. The `blit` CLI is project-local — always prefix with `npx`.

## Critical gotcha: Biome does not see the game file

`biome.json` only includes `src/**/*.js` and `*.js`, but the game is **`src/game.ts`** (TypeScript). So `npm run lint` and `npm run format` **silently skip the only source file**. Consequences:

- The Cursor `afterFileEdit` hook (`.cursor/hooks.json`) runs `npm run format` but it is a no-op on `game.ts`.
- Use `npm run typecheck` as the source of truth for whether a change is valid.
- Note that AGENTS.md and the kit docs refer to `src/game.js` — the actual file is `.ts`.

## BLIT386 engine rules (enforced by convention, not the linter)

These mirror `.cursor/rules/*.mdc` and `AGENTS.md`:

- **All screen coordinates/sizes must be integers.** Use `Vector2i(x, y)` for points and `Rect2i(x, y, w, h)` for boxes. `Vector2i` auto-floors. Floor any float (physics result, `Math.sin`) before passing it to a draw call.
- **Everything goes through the `BT` namespace** — never import or call engine internals. Getters are properties (`BT.displaySize`, `BT.ticks`, `BT.deltaSeconds`, `BT.camera`, `BT.palette`); actions are methods (`BT.clear(c)`, `BT.drawRectFill(rect, c)`, `BT.isKeyDown('ArrowLeft')`, `BT.isPointerActive(0)`, `BT.pointerPos(0)`, `BT.paletteSet(p)`).
- **Colors are palette slots, not RGB.** Slot 0 is always transparent. The palette is built once in `init()` via `BT.paletteCreate(16)` + `palette.set(slot, new Color32(r,g,b))`; draw with the numbered `COLOR_*` constants defined at the top of `game.ts`.
- **`await` all async loads** (fonts, sprites). Forgetting `await` is the most common bug.
- **No emoji** anywhere in code, comments, or text.

Local docs live in `docs/` (basics, drawing, input, palette, when-something-breaks) — read the relevant one on demand rather than loading all.

## Architecture of `src/game.ts`

A BLIT386 game is one class handed to `bootstrap()`. The lifecycle: optional `configure()`, then `async init()` once at startup, then `update()` and `render()` each ~60 times/sec. **`update()` mutates state; `render()` only draws — keep them separate.**

File layout, top to bottom:
1. `COLOR_*` palette-slot constants.
2. `Vec2` — a plain float 2D vector for physics math. **Distinct from the engine's integer `Vector2i`** — `Vec2` is used for all simulation; convert/floor to `Vector2i` only at draw time.
3. Entity classes: `Particle`, `PopUpText`, `Bumper`, `Target`, `Flipper`, `Wall`.
4. `Game` — holds all state (`gameState: 'start' | 'playing' | 'gameover'`, ball pos/vel, flippers, bumpers, targets, walls, score/lives, juice timers, particles, popups), and implements `init()` / `resetTable()` / `update()` / `render()`.
5. `bootstrap(Game)` at the end.

Physics notes: collisions use **4x sub-stepping** per frame for precision; the ball tracks `prevBallPos` for swept collision. High score persists to `localStorage` under key `pinball_high_score` (wrapped in try/catch). "Juice" (screen shake, combo multiplier, slingshot flashes, particle bursts, pop-up score text) is driven by timers ticked down in `update()`.

## Files owned by the BLIT kit

`.blit/`, `.cursor/`, `docs/`, and `AGENTS.md` are managed by the kit (`npx blit agents sync` regenerates the managed regions). Your own notes go below the managed marker in `AGENTS.md`. The game itself (`src/game.ts`), `package.json`, `tsconfig.json`, `biome.json`, `vite.config.js`, and `index.html` are user-owned and safe to edit freely.
