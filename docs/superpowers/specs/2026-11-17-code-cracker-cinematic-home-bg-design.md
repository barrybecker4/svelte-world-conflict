# Code Cracker cinematic home background

Date: 2026-11-17  
Package: `packages/code-cracker`  
Status: approved for planning

## Goal

Add a cinematic full-bleed background image to the Code Cracker **home screen only**, matching the sibling-game pattern used by Matchwise and similar titles.

## Decisions

| Topic | Choice |
| ----- | ------ |
| Scope | Home screen only (not name gate, lobby, configure, or in-game) |
| Mood | Abstract mind / neural / “cracking a code” — soft cyan glow, geometric lattice, no literal pegs |
| Asset source | Generate a new still with Cursor image generation |
| Wiring | Shared `Home` `backgroundImageSrc` + cyan-tinted dark `backgroundGradient` overlay |
| Structure | No branding config module or new unit suite for this pass |

## Art direction

- Wide landscape still suitable for `background-size: cover`
- Deep slate-black base with soft cyan neural filaments / geometric lattice
- Cerebral, cinematic, quiet intensity
- No text, no UI chrome, no colored pegs, no logos

## Integration

1. Save generated art as `packages/code-cracker/static/images/code-cracker-home-bg.png`.
2. In `packages/code-cracker/src/routes/+page.svelte`, on the home `Home` usage:
   - `backgroundImageSrc="/images/code-cracker-home-bg.png"`
   - `backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(8, 51, 68, 0.45))"` (dark slate → cyan-tinted, same readability pattern as Matchwise)
3. Leave name gate, lobby, configure, and in-game screens unchanged.

## Verification

- Confirm the PNG exists under `static/images/` and renders on the home screen with readable title/CTAs.
- Rely on existing Code Cracker unit/smoke coverage for regression; no new E2E assertion required unless something breaks.

## Out of scope

- Backgrounds on non-home routes
- Branding helper module / file-existence unit test (Barricade-style)
- Multiple art variants or A/B selection UI
