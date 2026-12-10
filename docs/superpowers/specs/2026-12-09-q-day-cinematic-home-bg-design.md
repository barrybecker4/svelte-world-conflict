# Q-Day cinematic home background

Date: 2026-12-09  
Package: `packages/q-day`  
Status: approved for planning

## Goal

Add a cinematic full-bleed background image to the Q-Day **home screen only**, matching the sibling-game pattern used by Code Cracker, Matchwise, and similar titles.

## Decisions

| Topic | Choice |
| ----- | ------ |
| Scope | Home screen only (not name gate, lobby, configure, or in-game) |
| Mood | Abstract post-quantum — lattice clouds, Merkle-tree light, dissolving key streams, with a recognizable Bitcoin logo accent |
| Palette | Deep navy-black base with saturated teal, cyan, violet, gold, and Bitcoin orange |
| Asset source | Cursor-generated still (chosen iteration: abstract C v2) |
| Wiring | Shared `Home` `backgroundImageSrc` + teal-tinted dark `backgroundGradient` overlay |
| Structure | No branding config module or new unit suite for this pass |

## Art direction

- Wide landscape still suitable for `background-size: cover`
- Abstract lattice / hash-tree / quantum particle stream (not literal vault hardware)
- Include classic Bitcoin ₿ logo as a glowing orange emblem in the composition
- No UI chrome, no watermarks, no readable body text beyond the Bitcoin mark

## Integration

1. Convert the chosen still (`…/assets/q-day-home-bg-option-c-abstract-v2.jpg`) to PNG and save as `packages/q-day/static/images/q-day-home-bg.png`.
2. In `packages/q-day/src/routes/+page.svelte`, on the home `Home` usage:
   - `backgroundImageSrc="/images/q-day-home-bg.png"`
   - `backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(19, 78, 74, 0.45))"` (dark slate → teal-tinted wash for title/CTA readability over the bright Bitcoin node)
3. Leave name gate, lobby, configure, campaign, practice, lab, and in-game screens unchanged.

## Verification

- Confirm the PNG exists under `packages/q-day/static/images/` and renders on the home screen with readable title/CTAs.
- Rely on existing Q-Day unit/smoke coverage for regression; no new E2E assertion required unless something breaks.

## Out of scope

- Backgrounds on non-home routes
- Branding helper module / file-existence unit test (Barricade-style)
- Shipping unused art variants (vault B options stay out of `static/`)
