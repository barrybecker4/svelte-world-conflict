# Design system reference

Repo-wide stack, commands, and agent conventions: [CLAUDE.md](../../CLAUDE.md).

Canonical design language for all games in this monorepo. This file is the entry point for
design-system extraction tools (e.g. Claude Design) and for anyone implementing redesigned screens.

## Source of truth

| Layer             | File                                                    | Notes                                                                                    |
| ----------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Tokens            | [src/styles/tokens.css](src/styles/tokens.css)          | Colors, spacing, type scale, radii, shadows, z-index, `--game-accent-*` slots            |
| Shared globals    | [src/styles/base.css](src/styles/base.css)              | Body, scrollbars, selection, focus ring, tooltips, button glow — all accent-token driven |
| Components        | `src/components/`                                       | ~40 Svelte 5 components, exported from [src/index.ts](src/index.ts)                      |
| Component catalog | Storybook (`npm run storybook -w shared-ui`, port 6006) | One `*.stories.ts` per component                                                         |

Each game imports tokens + base in its `src/app.css` and keeps only game-specific styles there
(accent overrides, board/map styles, player colors, animations).

## Per-game accents

A game rethemes the shared globals by overriding the `--game-accent-*` tokens in its `app.css`:

| Game                                            | Accent                                      | Where                                       |
| ----------------------------------------------- | ------------------------------------------- | ------------------------------------------- |
| world-conflict                                  | blue (default)                              | `packages/world-conflict/src/app.css`       |
| galactic-conflict                               | purple `#a855f7`                            | `packages/galactic-conflict/src/app.css`    |
| galactopoly                                     | blue (default)                              | `packages/galactopoly/src/app.css`          |
| into-the-singularity                            | blue (default)                              | `packages/into-the-singularity/src/app.css` |
| fermi-showdown                                  | cyan `#22d3ee` on zinc `#09090b`            | `packages/fermi-showdown/src/app.css`       |
| depths-and-dragons                              | default (amber branding via Home gradients) | `packages/depths-and-dragons/src/app.css`   |
| quantum-tic-tac-toe / tic-tac-toe / usage-stats | blue (default)                              | respective `app.css`                        |

Player colors and board/map palettes are game-specific and stay in each game package.

## Component inventory (shared-ui)

- **Layout**: `CollapsibleSidePanel` (in-game side nav — desktop fixed panel, mobile off-canvas drawer)
- **Primitives**: `Button` (variants: primary, secondary, danger, success, ghost; sizes sm/md/lg),
  `IconButton`, `Panel` (default, dark, glass, error, success), `Accordion` + `AccordionItem`
  (single-expand), `Section`, `Modal`, `Spinner`,
  `LoadingState`, `Tooltip`, `MetricTooltip`, `ComparisonValueTooltip`, `StatDisplay`,
  `CurrencyAmount`, `CashAmountSlider`, `NameInput`, `CopyToClipboardButton`, `BackToGamesLink`,
  `SourceCodeLink`, `TurnBanner`,
  `ToastContainer`, `FloatingTextMessage`, `DiceDisplay`, `ConnectionStatus`, `ConnectionError`,
  `AdBanner`, `InstallBanner`, `FeedbackButton`
- **Screens / flows**: `Home` (+ `HomeQuickJoin`), `Lobby` (+ `OpenGameRow`, `EditablePlayerName`),
  waiting room (`WaitingRoomShell`, `PlayerSlotCard`, `WaitingRoomStatusMessage`, `GameInfoHeader`,
  `InviteLinkButton`)
- **Modals**: `GameInstructionsModal`, `ConfirmationModal`, `FeedbackDialog` (bug reports
  auto-attach a viewport screenshot), `SoundTestModal`, `HistoricalStatsModal`
- **Charts**: `LineChart`, `PieChart`, `StackedBarChart` (Chart.js)
- **Auth**: `LoginForm`, `AccountPanel`, `HostSignInPrompt`
- **Audio**: `AudioButton`

## Screen inventory (every game)

1. **Home** — hero title (per-game gradient), tagline, CTAs (Play Lobby / Configure New Game /
   How to play), quick-join by game ID
2. **Lobby** — open games list with joinable player slots, editable player name, live updates
3. **Configure** — game options, player slots (human/AI/open), create game
4. **Waiting room** — player slot cards, invite link, host start controls, status message
5. **In-game** — game-specific board/map/panels (custom per game; uses shared modals and chrome)
6. **Game end** — victory/result modal or recap screen

## Non-negotiables

- **Dark-first**: all UIs designed on dark backgrounds (`--bg-page`, gray-900 family)
- **Touch**: `touch-action: manipulation` everywhere; touch targets comfortable on iPad
- **Accessibility**: visible `:focus-visible` ring (accent-colored), ARIA on interactive components
- **Tech**: Svelte 5 runes + snippets, Tailwind 4, no React; shared-ui is source-shared via Vite
  aliases (no build step)
- **Testing**: preserve `data-testid` attributes used by Playwright E2E
- **Formatting**: Prettier — 4 spaces, single quotes, no trailing commas; no emojis in logs
- **License**: AGPL-3.0 — network deployments must provide source
