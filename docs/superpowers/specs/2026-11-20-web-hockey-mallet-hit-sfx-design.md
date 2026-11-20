# Web Hockey: louder mallet-hit SFX (distinct timbre)

**Date:** 2026-11-20  
**Package:** `web-hockey`  
**Status:** Approved for implementation planning

## Problem

Mallet–puck collision SFX already play with force-scaled volume, but they feel quieter than wall hits at similar impact strength. The mallet sound is a low soft sliding tone (220→55 Hz); the wall is a brighter knock (420→90 Hz), so psychoacoustics make the mallet read as softer even with a slightly higher volume multiplier.

## Goal

Hard mallet hits should feel about as loud as hard wall hits at similar force, while keeping a clearly different timbre (rubber/wood thwack vs plastic rail knock). Soft taps remain quieter via existing intensity scaling.

## Non-goals

- Changing physics, closing-speed thresholds, or `intensityFromSpeed` mapping
- Changing wall, goal, or victory sounds
- Adding sample files or new audio APIs
- Mute/toggle behavior changes

## Approach

Retune only `SOUNDS.MALLET_HIT` in `packages/web-hockey/src/lib/client/audio/sounds.ts` (still `type: 'sliding'`). Keep wall config unchanged.

| | Wall (unchanged) | Mallet (new) |
|---|---|---|
| Character | Bright plastic rail knock | Mid rubber/wood thwack |
| `startFreq` → `endFreq` | 420 → 90 Hz | 320 → 70 Hz |
| `length` | 0.07 s | 0.09 s |
| `volume` | `EFFECT_VOLUME * 1.15` | `EFFECT_VOLUME * 1.25` |

Playback path stays as-is: sim emits `{ kind: 'mallet', intensity }`; client calls `audioSystem.playScaled(SOUNDS.MALLET_HIT, intensity)`.

## Testing

- Manual: enable audio, hard-hit the puck into a mallet and into a wall; volumes should feel comparable, timbres distinct.
- Soft taps should still be quieter than hard hits.
- No unit-test change required (config-only).

## Files

- `packages/web-hockey/src/lib/client/audio/sounds.ts` — only file to edit
