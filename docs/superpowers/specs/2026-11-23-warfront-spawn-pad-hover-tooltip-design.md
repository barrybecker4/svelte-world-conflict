# Warfront: spawn-pad hover tooltip (name + team)

**Date:** 2026-11-23  
**Package:** `warfront`  
**Status:** Approved for implementation planning

## Problem

In game configuration, the arena spawn preview shows occupied pads as colored markers with a slot number (and an on-marker team label in Teams mode). Hovering a pad does not show the commander’s display name, so players must scan the Players list to see who sits on which base.

## Goal

When hovering an occupied base/spawn pad in Warfront config, show an immediate, styled tooltip with the player name, and also the team when match mode is Teams.

## Non-goals

- Native browser `title` tooltips
- shared-ui dismissible `Tooltip` / `data-tooltip` CSS (preview `overflow: hidden` would clip top pads)
- Waiting-room or in-match minimap tooltips
- Changing drag-and-swap spawn assignment behavior
- Showing tips on empty pads

## Behavior

| Mode | Occupied pad tip | Empty pad |
|------|------------------|-----------|
| FFA | Display name only | No tip |
| Teams | `Name · Team X` | No tip |

Display-name fallback matches the Players list (`PlayerSlot.svelte`): `slot.name`, else `AI {n}` for AI slots, else `Player {n}`. Team text uses existing `teamLabel(teamId)`.

Tip appears immediately on pointer enter (no browser delay). Clears on pointer leave, when drag starts on that pad, and on pointer cancel. Do not show the tip while dragging.

## UI

- One floating tip element inside the spawn overlay (not per-pad pseudo-elements), so it is not clipped by `.spawn-preview { overflow: hidden }`.
- Anchored to the hovered pad’s fractional position; preferred placement is above the pad (`translate(-50%, -100%)` + small gap). If that would clip past the top of the overlay, flip below the pad.
- Dark panel (~`rgba(15, 23, 42, 0.97)`), light border, small radius, compact type — same family as Warfront tech-node tips. `pointer-events: none`. Keep pad `cursor: grab` (not `help`).
- `role="tooltip"` and `data-testid="spawn-pad-tooltip"`. Enrich pad `aria-label` with the same text for accessibility.

## Implementation

- Primary file: `packages/warfront/src/lib/components/configuration/ArenaSpawnPreview.svelte`
- Pure helper (unit-tested): `spawnPadTooltipText(slot, matchMode) → string | null`
  - Suggested location: `packages/warfront/src/lib/game/ui/` (or next to spawn assignment helpers if that fits better)
- State: `hoveredPad: number | null` set on occupied-pad `pointerenter`; cleared as above
- Render one conditional tip div when `hoveredPad` resolves to an occupant and tip text is non-null

## Testing

- Unit: `spawnPadTooltipText` — FFA name-only; Teams name + team; AI/Open/Set name fallbacks; null when inappropriate
- Manual: hover occupied pads near map edges (flip placement); confirm tip vanishes while dragging and on empty pads
