---
status: accepted
---

# Q-Day: in-package pure core, toy cryptography, no session worker

Q-Day teaches post-quantum **signatures** with intentionally breakable toys. Pure isomorphic logic (toy hash, schemes, attackers, co-op reducer) lives under [`packages/q-day/src/lib/core`](../../packages/q-day/src/lib/core): no DOM, no Node-only APIs, Vitest-first. The SvelteKit app and Pages API both import from that folder.

## Why not a separate `*-core` package

[`mastery-quest-core`](../../packages/mastery-quest-core) and [`dnd-game-core`](../../packages/dnd-game-core) exist because a **second deployable** (LLM session worker) must share rules. Q-Day has one Pages deployable and uses the **shared WebSocket worker** only (same shape as tic-tac-toe / code-cracker). A second package would add registration overhead without a second consumer.

## Toy cryptography

Default dials are tiny (e.g. `hashBits = 4`) so attacks are visible. Every UI surface labels crypto as **TOY** and can show real sizes for honesty. No real keys or secrets are generated or stored. A future "Real mode" with production libraries is explicitly out of scope for the first version.

## Deterministic co-op reducer

Co-op "Migrate Before Q-Day" follows [ADR 0005](./0005-action-sync-protocol.md): a pure reducer, seeded PRNG for all randomness, clients replay the same actions. Practice mode runs the same reducer client-side. Action schema and epoch resolution land with Phase 4; this ADR locks the boundary and honesty rules up front.

## Consequences

- Agents and reviewers treat `src/lib/core/**` as the rules boundary; UI must not reimplement scheme math.
- Do not add a Q-Day session/room worker unless a future requirement needs server-only secrets or LLM calls (neither is planned).
- Player copy must prefer "sign" / "forge" over "encrypt" / "hack".
