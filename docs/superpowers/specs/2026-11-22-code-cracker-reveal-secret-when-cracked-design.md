# Code Cracker Reveal Secret when cracked (Master view)

Date: 2026-11-22  
Package: `packages/code-cracker`  
Status: approved for planning

## Goal

In Master view, when a Guesser cracks the Secret, always show the Secret pegs in the top Secret bar — even if the Master had previously hidden them. After a crack, Hide is no longer available for that match.

## Constraints

| Topic | Choice |
| ----- | ------ |
| Trigger | Cracked win only (`COMPLETED` and not `noWinner`) |
| No-winner / resign-out | Unchanged: keep current Show/Hide behavior |
| Guesser view | Unchanged |
| Scope | `packages/code-cracker` only |

## Decisions

| Topic | Choice |
| ----- | ------ |
| Mechanism | Optional `forceReveal` prop on `MasterSecretBar` (default `false`) |
| Hide after crack | Not allowed: omit Show/Hide while `forceReveal` |
| Local `hidden` state | Ignored while `forceReveal`; no need to mutate `hidden` |
| Placement | Secret bar stays at the top of the game page (already) |

## Behavior

1. While the match is `ACTIVE` (or completed with `noWinner`), Master Secret bar behaves as today: locked Secret defaults to hidden (`?` dots); Show/Hide toggles visibility.
2. When `forceReveal` is true and the Secret is locked: render the real `PegRow` for the Secret; do not render the Show/Hide control.
3. Game page (Master path) sets  
   `forceReveal={phase === 'completed' && !game.codeCracker.noWinner}`.
4. Rematch / new match: new component instance or fresh `ACTIVE` state restores default hide behavior.

## Components

### `MasterSecretBar.svelte`

- Add `forceReveal?: boolean` (default `false`).
- Locked + `forceReveal`: show `PegRow`, no toggle button.
- Locked + `!forceReveal`: existing hidden/show toggle path.

### `src/routes/game/[gameId]/+page.svelte`

- Pass `forceReveal` as above into `MasterSecretBar`.

## Testing

- Assert that with locked secret and `forceReveal`, pegs are visible and `toggle-secret` is absent.
- Optional smoke/e2e: after a cracked win in Master view, Secret pegs visible at top without needing Show.

## Out of scope

- Changing Guesser redaction or revealing the Secret to Guessers before/during play.
- Reordering or relocating the Secret bar.
- Auto-reveal on no-winner completions.
