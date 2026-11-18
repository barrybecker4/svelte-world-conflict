# Code Cracker Cinematic Home Background Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a cinematic abstract cyan neural background on the Code Cracker home screen only.

**Architecture:** Generate one landscape PNG into Code Cracker static assets, then pass it through the shared `Home` component’s existing `backgroundImageSrc` / `backgroundGradient` props (same pattern as Matchwise).

**Tech Stack:** SvelteKit static assets, shared-ui `Home`, Cursor image generation.

## Global Constraints

- Scope: home screen only (`packages/code-cracker/src/routes/+page.svelte` home branch).
- Asset path: `/images/code-cracker-home-bg.png` → `packages/code-cracker/static/images/code-cracker-home-bg.png`.
- Mood: abstract neural / code-cracking, cyan on deep slate, no text, no pegs, no UI.
- Overlay: `linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(8, 51, 68, 0.45))`.
- No branding config module; no new unit suite.

---

### Task 1: Generate and place home background image

**Files:**
- Create: `packages/code-cracker/static/images/code-cracker-home-bg.png`

**Interfaces:**
- Consumes: art direction from `docs/superpowers/specs/2026-11-17-code-cracker-cinematic-home-bg-design.md`
- Produces: static file served at `/images/code-cracker-home-bg.png`

- [x] **Step 1: Generate the image**

Use Cursor `GenerateImage` with aspect ratio `16:9` and description:

> Cinematic full-bleed abstract background for a multiplayer puzzle game. Deep slate-black void with soft cyan neural filaments and a faint geometric lattice suggesting a mind cracking a code. Atmospheric volumetric glow, quiet cerebral intensity, no text, no UI, no logos, no colored pegs, no people, no faces. Wide landscape composition suitable as a website hero background cover image.

Save/copy result to `packages/code-cracker/static/images/code-cracker-home-bg.png`.

- [x] **Step 2: Verify the file exists**

Run: `test -f packages/code-cracker/static/images/code-cracker-home-bg.png && ls -la packages/code-cracker/static/images/code-cracker-home-bg.png`

Expected: file present, non-zero size.

- [ ] **Step 3: Commit** (only if user requested a commit)

```bash
git add packages/code-cracker/static/images/code-cracker-home-bg.png
git commit -m "$(cat <<'EOF'
Add Code Cracker cinematic home background art.

EOF
)"
```

---

### Task 2: Wire Home props

**Files:**
- Modify: `packages/code-cracker/src/routes/+page.svelte` (home `<Home>` usage)

**Interfaces:**
- Consumes: `/images/code-cracker-home-bg.png` from Task 1
- Produces: home screen renders image under dark cyan overlay

- [x] **Step 1: Add background props to Home**

On the existing `<Home>` in the `lobby.view === 'home'` branch, add:

```svelte
backgroundImageSrc="/images/code-cracker-home-bg.png"
backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(8, 51, 68, 0.45))"
```

Keep existing `gameTitle`, `tagline`, `titleGradient`, handlers, and `openGamesCount` unchanged.

- [x] **Step 2: Sanity-check the props are present**

Run: `rg -n 'backgroundImageSrc|backgroundGradient' packages/code-cracker/src/routes/+page.svelte`

Expected: both props appear on the home `Home` usage with the paths/values above.

- [ ] **Step 3: Commit** (only if user requested a commit)

```bash
git add packages/code-cracker/src/routes/+page.svelte
git commit -m "$(cat <<'EOF'
Wire Code Cracker home cinematic background.

EOF
)"
```

---

## Spec coverage

| Spec requirement | Task |
| ---------------- | ---- |
| Generate PNG art | Task 1 |
| Place under `static/images/code-cracker-home-bg.png` | Task 1 |
| Pass `backgroundImageSrc` + cyan overlay gradient | Task 2 |
| Home only; other screens unchanged | Task 2 (only home branch touched) |
| No branding module / new tests | Honored by omission |
