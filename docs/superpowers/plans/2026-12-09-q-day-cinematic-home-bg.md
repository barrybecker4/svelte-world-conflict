# Q-Day Cinematic Home Background Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the chosen abstract post-quantum cinematic background (with Bitcoin accent) on the Q-Day home screen only.

**Architecture:** Convert the already-chosen Cursor-generated still into a PNG under Q-Day static assets, then pass it through the shared `Home` component’s existing `backgroundImageSrc` / `backgroundGradient` props (same pattern as Code Cracker / Matchwise).

**Tech Stack:** SvelteKit static assets, shared-ui `Home`, macOS `sips` for JPG→PNG conversion.

## Global Constraints

- Scope: home screen only (`packages/q-day/src/routes/+page.svelte` home branch).
- Asset path: `/images/q-day-home-bg.png` → `packages/q-day/static/images/q-day-home-bg.png`.
- Source still: `…/assets/q-day-home-bg-option-c-abstract-v2.jpg` (abstract C v2 — lattice / Merkle-tree / Bitcoin node).
- Overlay: `linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(19, 78, 74, 0.45))`.
- No branding config module; no new unit suite; do not ship unused vault B variants into `static/`.

---

### Task 1: Place home background image

**Files:**
- Create: `packages/q-day/static/images/q-day-home-bg.png`

**Interfaces:**
- Consumes: approved art from `docs/superpowers/specs/2026-12-09-q-day-cinematic-home-bg-design.md` and source JPG `q-day-home-bg-option-c-abstract-v2.jpg`
- Produces: static file served at `/images/q-day-home-bg.png`

- [x] **Step 1: Ensure images directory exists**

```bash
mkdir -p packages/q-day/static/images
```

- [x] **Step 2: Convert chosen JPG to PNG in static**

```bash
SRC="/Users/barry/.grok/agent-host-daemon/projects/Users-barry-projects-svelte-world-conflict/assets/q-day-home-bg-option-c-abstract-v2.jpg"
DEST="packages/q-day/static/images/q-day-home-bg.png"
test -f "$SRC"
sips -s format png "$SRC" --out "$DEST"
```

Expected: `sips` writes PNG without error.

- [x] **Step 3: Verify the file exists**

```bash
test -f packages/q-day/static/images/q-day-home-bg.png && file packages/q-day/static/images/q-day-home-bg.png && ls -la packages/q-day/static/images/q-day-home-bg.png
```

Expected: PNG image data, non-zero size.

- [ ] **Step 4: Commit** (only if user requested a commit)

```bash
git add packages/q-day/static/images/q-day-home-bg.png
git commit -m "$(cat <<'EOF'
Add Q-Day cinematic home background art.

EOF
)"
```

---

### Task 2: Wire Home props

**Files:**
- Modify: `packages/q-day/src/routes/+page.svelte` (home `<Home>` usage around the `lobby.view === 'home'` branch)

**Interfaces:**
- Consumes: `/images/q-day-home-bg.png` from Task 1
- Produces: home screen renders image under dark teal overlay

- [x] **Step 1: Add background props to Home**

On the existing `<Home>` in the `lobby.view === 'home'` branch, add these two props (keep all other props unchanged):

```svelte
backgroundImageSrc="/images/q-day-home-bg.png"
backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(19, 78, 74, 0.45))"
```

Resulting `<Home>` block:

```svelte
<Home
    gameTitle="Q-Day"
    tagline="Learn post-quantum signatures before the quantum clock runs out"
    titleGradient={['#5eead4', '#14b8a6']}
    backgroundImageSrc="/images/q-day-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.72), rgba(19, 78, 74, 0.45))"
    openGamesCount={lobby.games.length}
    onPlayLobby={lobby.goToLobby}
    onConfigureNewGame={openConfigure}
    onHowToPlay={() => (showInstructionsModal = true)}
    onJoin={handleJoinByGameId}
/>
```

- [x] **Step 2: Sanity-check the props are present**

```bash
rg -n 'backgroundImageSrc|backgroundGradient' packages/q-day/src/routes/+page.svelte
```

Expected: both props appear with `/images/q-day-home-bg.png` and the teal overlay gradient above.

- [x] **Step 3: Visual check (optional if wrangler already running)**

```bash
npm run dev:wrangler -w q-day
```

Open home at the local Q-Day port (5194 / proxy 6194). Confirm art shows behind the glass panel and title/CTAs remain readable. Name gate / lobby / configure stay without this background.

- [ ] **Step 4: Commit** (only if user requested a commit)

```bash
git add packages/q-day/src/routes/+page.svelte
git commit -m "$(cat <<'EOF'
Wire Q-Day home cinematic background.

EOF
)"
```

---

## Spec coverage

| Spec requirement | Task |
| ---------------- | ---- |
| Convert C v2 still to PNG under `static/images/q-day-home-bg.png` | Task 1 |
| Pass `backgroundImageSrc` + teal overlay gradient | Task 2 |
| Home only; other screens unchanged | Task 2 (only home branch touched) |
| Do not ship unused vault B variants | Honored by omission |
| No branding module / new tests | Honored by omission |
