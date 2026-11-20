# Web Hockey Mallet-Hit SFX Retune Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make hard mallet–puck hits feel about as loud as hard wall hits while keeping a distinct mid rubber/wood thwack timbre.

**Architecture:** Config-only change to `SOUND_CONFIGS[SOUNDS.MALLET_HIT]` in web-hockey. Physics, intensity mapping, and playback path stay unchanged.

**Tech Stack:** Web Audio via `ConfigDrivenAudioSystem` / sliding synth in multiplayer-framework.

## Global Constraints

- Only edit `packages/web-hockey/src/lib/client/audio/sounds.ts` for the sound change.
- Wall / score / victory / click configs unchanged.
- No physics or SFX threshold changes.
- Spec: `docs/superpowers/specs/2026-11-20-web-hockey-mallet-hit-sfx-design.md`.

---

### Task 1: Retune `MALLET_HIT` sliding config

**Files:**
- Modify: `packages/web-hockey/src/lib/client/audio/sounds.ts` (MALLET_HIT block)
- Also commit: `docs/superpowers/plans/2026-11-20-web-hockey-mallet-hit-sfx.md` (this plan)

**Interfaces:**
- Consumes: existing `SOUNDS.MALLET_HIT` key and `playScaled` volume scaling
- Produces: updated sliding params — `startFreq: 320`, `endFreq: 70`, `volume: EFFECT_VOLUME * 1.25`, `length: 0.09`

- [x] **Step 1: Update MALLET_HIT config**

Replace the mallet block with:

```ts
    // Mid rubber/wood thwack (loudness ~wall; distinct from bright rail knock)
    [SOUNDS.MALLET_HIT]: {
        type: 'sliding',
        startFreq: 320,
        endFreq: 70,
        volume: EFFECT_VOLUME * 1.25,
        length: 0.09
    },
```

- [x] **Step 2: Verify config values**

Run:

```bash
rg -n "MALLET_HIT|startFreq|endFreq|1\.25|0\.09" packages/web-hockey/src/lib/client/audio/sounds.ts
```

Expected: mallet block shows 320, 70, `1.25`, `0.09`; wall still 420 / 90 / `1.15` / `0.07`.

- [x] **Step 3: Manual listen (if game is running)**

Enable audio in Web Hockey; hard mallet hit vs hard wall hit should feel similar loudness, different timbre. Soft taps still quieter.

- [x] **Step 4: Commit**

```bash
git add packages/web-hockey/src/lib/client/audio/sounds.ts docs/superpowers/plans/2026-11-20-web-hockey-mallet-hit-sfx.md
git commit -m "$(cat <<'EOF'
Retune Web Hockey mallet hit SFX for wall-comparable loudness.

EOF
)"
```
