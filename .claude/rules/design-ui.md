---
paths:
  - "packages/shared-ui/**"
  - "packages/*/src/app.css"
  - "packages/*/src/routes/**"
  - "packages/*/src/lib/components/**"
---

# UI and design system rules

Read [packages/shared-ui/DESIGN.md](../../packages/shared-ui/DESIGN.md) before adding or changing UI.

## Source of truth

- Tokens: `packages/shared-ui/src/styles/tokens.css`
- Shared globals: `packages/shared-ui/src/styles/base.css`
- Components: `packages/shared-ui/src/components/` (export from `packages/shared-ui/src/index.ts`)
- Component catalog: `npm run storybook -w shared-ui` (port 6006)

## Non-negotiables

- Dark-first UI on `--bg-page` / gray-900 family backgrounds
- Per-game personality via `--game-accent-*` overrides in each game's `app.css` after token import
- Svelte 5 runes + snippets; Tailwind 4; no React
- Reuse `shared-ui` components before inventing new primitives
- Preserve Playwright `data-testid` attributes (`waiting-room`, `game-interface`, etc.)
- Touch-friendly targets (`touch-action: manipulation`); visible `:focus-visible` rings
- Board/map/player colors stay in game packages, not shared-ui
- Prettier: 4 spaces, single quotes, no trailing commas
