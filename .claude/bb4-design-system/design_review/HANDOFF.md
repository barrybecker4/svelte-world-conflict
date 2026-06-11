# Handoff: Shared UI Design Review — BB4 Games

## Overview

This package contains a comprehensive design review of the shared UI components used across all BB4 Games (`barrybecker4/svelte-world-conflict`). The review covers the three main shared screens — **Home**, **Lobby**, and **Waiting Room** — plus a component-level audit of `Button`, `Panel`, and `ConnectionStatus`.

The deliverable is `Design Review.html`. Open it in a browser to see current-state reproductions side-by-side with proposed redesigns, with annotated issues and changes for each.

## About the Design Files

The HTML file in this bundle is a **design reference** — a static prototype showing intended look and proposed changes. It is NOT production code to copy. Your task is to **implement these changes in the actual Svelte components** in `packages/shared-ui/src/`, following the existing project conventions (Svelte 5 runes, Tailwind 4, no React, token-driven styles, `data-testid` preservation).

## Fidelity

**High-fidelity.** The proposed artboards use exact token values from `tokens.css` and exact component patterns from the codebase. Implement changes pixel-accurately using the existing design system.

---

## Files Changed

All changes are in `packages/shared-ui/src/`. Do not change game-package files unless noted.

---

## 1. Home Screen

### Files
- `components/home/Home.svelte`
- `components/home/HomeQuickJoin.svelte`

### Changes

**Home.svelte**

1. **CTA copy**: Change `"Play (Lobby)"` → `"Browse open games"` on the primary button.

2. **CTA layout**: Change from 3-column equal grid to a stacked hierarchy:
   ```
   [Browse open games]           ← full-width primary, large, glow shadow
   [Configure new game] [How to play]  ← 2-column row, ghost buttons
   ```
   CSS:
   ```css
   /* Primary */
   .cta-primary {
     display: block;
     width: 100%;
     margin-bottom: 0.75rem;
     box-shadow: 0 0 24px var(--game-accent-glow);
     border-radius: 8px;
     padding: 16px 24px;
     font-size: 1.05rem;
   }
   /* Secondary row */
   .cta-secondary-row {
     display: grid;
     grid-template-columns: 1fr 1fr;
     gap: 0.75rem;
     margin-bottom: 1.75rem;
   }
   ```

3. **Panel opacity**: In `.home-bg` → `Panel` call, the `glass` variant currently renders at 90% opacity which kills the backdrop blur. The `Panel` fix (see §4) adds an `interactive` prop — no change needed here, but test that blur is visible after the Panel fix.

4. **Quick Join section (remove header label)**: In `HomeQuickJoin.svelte`, the `showHeader` prop defaults `true` and shows "QUICK JOIN" in uppercase. Pass `showHeader={false}` from `Home.svelte` so only the input+button row shows. The input placeholder `"Enter game ID (or paste /game/...)"` is adequate affordance.

5. **Join button variant**: Change `variant="success"` → `variant="primary"` on the Join button in `HomeQuickJoin.svelte`. Green join here is inconsistent — accent blue is appropriate.

---

## 2. Lobby

### Files
- `components/lobby/Lobby.svelte`
- `components/lobby/OpenGameRow.svelte`

### Changes

**Lobby.svelte**

1. **Replace hardcoded hex values with token variables**. Search and replace:
   | Hardcoded | Token |
   |-----------|-------|
   | `#e5e7eb` | `var(--text-primary)` |
   | `#9ca3af` | `var(--text-tertiary)` |
   | `color: #e5e7eb` (h3) | `color: var(--text-primary)` |

2. **Footer buttons**: Replace the two raw `<button>` elements in the `<footer>` with the `Button` component (already imported elsewhere):
   ```svelte
   <Button variant="ghost" size="sm" onclick={handleBackHome}>← Leave</Button>
   <Button variant="ghost" size="sm" onclick={handleHowToPlay}>How to play</Button>
   ```
   Change `justify-content: center` → `justify-content: space-between` on `.footer-buttons`.

3. **Container border**: Soften the lobby container border from `2px solid var(--game-accent-strong)` → `1px solid rgba(59, 130, 246, 0.28)`. The heavy accent border competes with game content.

4. **Section header with count chip**: Replace the plain `<h3>Open Games ({games.length})</h3>` with:
   ```svelte
   <div class="games-section-header">
     <span class="games-label">Open Games</span>
     <span class="games-count">{games.length}</span>
   </div>
   ```
   ```css
   .games-section-header {
     display: flex;
     align-items: center;
     gap: 0.6rem;
     margin-bottom: 0.875rem;
   }
   .games-label {
     font-size: 0.72rem;
     font-weight: 700;
     text-transform: uppercase;
     letter-spacing: 0.08em;
     color: var(--text-tertiary);
   }
   .games-count {
     background: rgba(59, 130, 246, 0.15);
     color: var(--game-accent-soft);
     border: 1px solid rgba(59, 130, 246, 0.3);
     border-radius: 12px;
     padding: 0.12rem 0.55rem;
     font-size: 0.7rem;
     font-weight: 700;
   }
   ```

**OpenGameRow.svelte**

1. **Game ID display**: Replace the `<span class="game-id-label">Game: </span>` prefix with a styled `<code>` chip:
   ```svelte
   <code class="game-id-chip">{game.gameId}</code>
   ```
   ```css
   .game-id-chip {
     font-size: 0.825rem;
     font-weight: 600;
     color: var(--text-primary);
     background: rgba(96, 165, 250, 0.1);
     border: 1px solid rgba(96, 165, 250, 0.2);
     padding: 0.2rem 0.5rem;
     border-radius: 4px;
   }
   ```

2. **Slot layout**: Change `.player-slots` from `flex-wrap` to a CSS grid:
   ```css
   .player-slots {
     display: grid;
     grid-template-columns: repeat(var(--slot-count, 4), 1fr);
     gap: 0.4rem;
   }
   ```
   Set `--slot-count` via inline style: `style="--slot-count: {rosterSize}"`.

3. **Open slots badge**: After the `game-details` div in the header, add a count of open slots:
   ```svelte
   {#if openSlotCount > 0}
     <span class="open-badge">{openSlotCount} open</span>
   {/if}
   ```
   Derive `openSlotCount` from `visibleSlots.filter(s => s.slotInfo.canJoin).length`.
   ```css
   .open-badge {
     background: rgba(34, 197, 94, 0.14);
     color: var(--color-success);
     border: 1px solid rgba(34, 197, 94, 0.28);
     border-radius: 10px;
     padding: 0.1rem 0.45rem;
     font-size: 0.68rem;
     font-weight: 700;
   }
   ```

4. **"AI" label**: In the slot button text, if `slotInfo.type === 'ai'`, display `"Computer"` instead of whatever `slotInfo.name` is. Check `slotUtils.ts` for where this label originates and update there if possible; otherwise override in the template.

---

## 3. Waiting Room

### Files
- `components/waitingRoom/GameInfoHeader.svelte`
- `components/waitingRoom/PlayerSlotCard.svelte`
- `components/waitingRoom/WaitingRoomStatusMessage.svelte`

### Changes

**GameInfoHeader.svelte**

1. **Remove the emoji**: Delete `🎮 ` from `{headline}` — this violates the "no emoji" rule in `DESIGN.md`. The component just renders `{headline}` so the fix is to remove the emoji from every caller site, OR strip it in the component with a simple string replace. **Preferred**: remove from all caller sites in the game packages.

2. **Fix gradient**: The `h1` uses `linear-gradient(135deg, #60a5fa, #a855f7)` mixing blue+purple. Replace with the single-accent gradient matching the rest of the system:
   ```css
   background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
   ```

3. **Layout refactor** — split from center-aligned single block to flex row:
   ```svelte
   <div class="header">
     <div class="header-left">
       <h1>{headline}</h1>
       {#if subtitle}
         <div class="subtitle-wrap">{@render subtitle()}</div>
       {:else}
         <div class="game-info">
           <code class="game-id-chip">{gameId}</code>
           <span class="separator">·</span>
           <span class="player-status">{playerCount}/{maxPlayers} players</span>
         </div>
       {/if}
     </div>
     {#if showConnectionStatus}
       <ConnectionStatus {isConnected} />
     {/if}
   </div>
   ```
   ```css
   .header {
     display: flex;
     align-items: center;
     justify-content: space-between;
     margin-bottom: 1.75rem;
     padding-bottom: 1rem;
     border-bottom: 1px solid rgba(255, 255, 255, 0.08);
     text-align: left; /* remove text-align:center */
   }
   ```
   Update `ConnectionStatus.svelte` to render as a pill (see §4).

**PlayerSlotCard.svelte**

1. **Add avatar circle**: Above the `.slot-content` block, add an initial-circle:
   ```svelte
   <div class="slot-avatar" style="background: {slotInfo.type === 'open' ? 'transparent' : slotInfo.color}; border: {slotInfo.type === 'open' ? '2px dashed var(--border-light)' : 'none'}">
     {#if slotInfo.type === 'open'}
       <!-- person icon SVG -->
       <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--border-light)" stroke-width="2">
         <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
         <circle cx="12" cy="7" r="4"/>
       </svg>
     {:else if slotInfo.type === 'ai'}
       <!-- robot icon SVG -->
       <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: #a78bfa">
         <rect x="3" y="11" width="18" height="11" rx="2"/>
         <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
         <line x1="12" y1="11" x2="12" y2="15"/>
       </svg>
     {:else}
       {slotInfo.name.charAt(0).toUpperCase()}
     {/if}
   </div>
   ```
   ```css
   .slot-avatar {
     width: 36px;
     height: 36px;
     border-radius: 50%;
     display: flex;
     align-items: center;
     justify-content: center;
     font-weight: 700;
     font-size: 0.875rem;
     color: #fff;
     flex-shrink: 0;
   }
   .slot-content {
     display: flex;
     align-items: center;
     gap: 0.75rem; /* change from border-left layout to flex row */
     border-left: none; /* remove the border-left approach */
   }
   ```

2. **Open slot indicator**: Replace the blink-dot animation with a "Waiting" label using a pulsing dot:
   ```svelte
   {#if slotInfo.type === 'open'}
     <span class="waiting-indicator">
       <span class="waiting-dot"></span>Waiting
     </span>
   {/if}
   ```
   ```css
   .waiting-indicator {
     display: flex;
     align-items: center;
     gap: 0.25rem;
     font-size: 0.68rem;
     color: var(--color-success);
     font-weight: 600;
   }
   .waiting-dot {
     width: 5px;
     height: 5px;
     background: var(--color-success);
     border-radius: 50%;
     animation: pulse 2s infinite;
   }
   @keyframes pulse {
     0%, 100% { opacity: 1; }
     50% { opacity: 0.35; }
   }
   ```

3. **Open slot border**: Change open slot card to use dashed border:
   ```svelte
   <div class="player-slot {slotInfo.type}" class:current-player={slotInfo.isCurrentPlayer} style:border-style={slotInfo.type === 'open' ? 'dashed' : 'solid'}>
   ```

**WaitingRoomStatusMessage.svelte**

1. **Remove emoji**: Delete `⏳ ` from the waiting text and `🚀 ` from the ready text.

2. **Collapse to single row**: Replace the three-element stacked layout (waiting-text, help-text, invite-row) with a single inline flex row:
   ```svelte
   {#if openSlotsCount > 0}
     <div class="status-row">
       <span class="status-text">
         Waiting for <strong>{openSlotsCount} more {openSlotsCount === 1 ? 'player' : 'players'}</strong> — share the link:
       </span>
       <InviteLinkButton {gameId} label="Copy link" size="sm" variant="secondary" />
     </div>
   {:else}
     <p class="status-ready">All players ready</p>
   {/if}
   ```
   ```css
   .status-row {
     display: flex;
     align-items: center;
     justify-content: space-between;
     gap: 1rem;
     background: rgba(30, 41, 59, 0.4);
     border: 1px solid var(--border-medium);
     border-radius: 10px;
     padding: 0.875rem 1.1rem;
   }
   .status-text {
     font-size: 0.825rem;
     color: var(--text-secondary);
   }
   .status-text strong {
     color: var(--text-primary);
     font-weight: 600;
   }
   .status-ready {
     font-size: 1rem;
     font-weight: 600;
     color: var(--color-success);
     text-align: center;
   }
   ```

---

## 4. Components

### Button.svelte

1. **Border radius**: Change from `border-radius: 6px` → `border-radius: 8px` in `.btn-base`.

2. **Secondary at rest**: Make secondary look active (not disabled-gray):
   ```css
   .btn-secondary {
     background: transparent;
     color: var(--text-secondary);
     border: 1px solid var(--border-light);
   }
   .btn-secondary:hover:not(.btn-disabled):not(.btn-loading) {
     background: rgba(255, 255, 255, 0.06);
     border-color: var(--game-accent-soft);
     color: var(--text-primary);
   }
   ```

3. **Focus visible offset**: In `base.css`, update the existing rule:
   ```css
   :focus-visible {
     outline: 2px solid var(--game-accent);
     outline-offset: 3px; /* was 2px */
   }
   ```

### Panel.svelte

1. **Add `interactive` prop** (default `false`). Gate the hover border change:
   ```svelte
   let { ..., interactive = false }: Props = $props();
   ```
   ```css
   /* Remove the blanket rule: */
   /* .panel-base:hover { border-color: var(--game-accent-soft); } */

   /* Replace with: */
   .panel-interactive:hover {
     border-color: var(--game-accent-soft);
   }
   ```
   Add `interactive && 'panel-interactive'` to the class list.

2. **Glass opacity**: Change `rgba(31, 41, 55, 0.9)` → `rgba(10, 18, 35, 0.75)` in `.panel-glass`. Increase blur from `backdrop-filter: blur(4px)` → `blur(12px)`.

3. **Remove hardcoded heights**: Delete `min-height: 300px` and `max-height: 400px` from `.panel-lg.panel-dark`. These cause layout issues — let content determine height.

### ConnectionStatus.svelte

1. **Render as a pill** (the component is already used by `GameInfoHeader`; make it self-contained):
   ```svelte
   <div class="connection-pill" class:connected={isConnected} class:disconnected={!isConnected}>
     <span class="dot"></span>
     <span class="label">{isConnected ? 'Live' : 'Offline'}</span>
   </div>
   ```
   ```css
   .connection-pill {
     display: inline-flex;
     align-items: center;
     gap: 0.35rem;
     border-radius: 20px;
     padding: 0.3rem 0.7rem;
     font-size: 0.72rem;
     font-weight: 600;
   }
   .connection-pill.connected {
     background: rgba(34, 197, 94, 0.1);
     border: 1px solid rgba(34, 197, 94, 0.3);
     color: #4ade80;
   }
   .connection-pill.connected .dot { background: #22c55e; }
   .connection-pill.disconnected {
     background: rgba(239, 68, 68, 0.1);
     border: 1px solid rgba(239, 68, 68, 0.3);
     color: #f87171;
   }
   .connection-pill.disconnected .dot { background: #ef4444; }
   .dot {
     width: 6px;
     height: 6px;
     border-radius: 50%;
   }
   ```

2. **Add reconnecting state**: Add a `reconnecting?: boolean` prop. When true, show amber color + spinning indicator.

---

## Testing Checklist

After implementing, verify:

- [ ] `data-testid` attributes on all modified interactive elements are preserved
- [ ] `npm run check -w shared-ui` passes with no TypeScript errors
- [ ] `npm run lint` passes
- [ ] Storybook (`npm run storybook -w shared-ui`) shows updated variants for Button, Panel, ConnectionStatus
- [ ] Home screen: blur visible on glass panel, hierarchy clear on all 3 CTAs
- [ ] Lobby: game rows render cleanly at 2, 3, and 4 players in the grid layout
- [ ] Waiting Room: no emoji rendered anywhere; open slot uses dashed border; AI slot shows robot icon
- [ ] Mobile (375px): all touch targets ≥ 44px; no horizontal scroll in lobby rows
- [ ] Playwright smoke: `npm run test:e2e:smoke` all games still pass

---

## Design Tokens Reference

All values are in `packages/shared-ui/src/styles/tokens.css`. Key ones used in these changes:

| Token | Value |
|-------|-------|
| `--game-accent` | `#3b82f6` |
| `--game-accent-soft` | `#60a5fa` |
| `--game-accent-glow` | `rgba(59,130,246,0.5)` |
| `--bg-page` | `#0f172a` |
| `--text-primary` | `#f8fafc` |
| `--text-secondary` | `#cbd5e1` |
| `--text-tertiary` | `#94a3b8` |
| `--border-light` | `#475569` |
| `--border-medium` | `#374151` |
| `--color-success` | `#22c55e` |
| `--color-error` | `#ef4444` |

---

## Assets

The design review HTML references `../assets/home-bg.png` for the home screen background. The actual asset lives at `packages/world-conflict/static/images/home-bg.png` (or equivalent per game). No new assets needed.

---

## Files in this package

| File | Purpose |
|------|---------|
| `Design Review.html` | Open in browser — current vs. proposed side-by-side for all 3 screens + component audit |
| `HANDOFF.md` | This file — implementation spec for Claude Code |
