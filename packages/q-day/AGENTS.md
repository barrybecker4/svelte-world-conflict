# Q-Day

Package-scoped agent notes for [`packages/q-day`](./).

## Scope

- Prefer edits under `packages/q-day/` only.
- Touch `packages/multiplayer-framework` or `packages/shared-ui` only when Q-Day needs a shared platform/UI change.
- Do not browse or modify other game packages unless explicitly asked.

## Hard rule

**Toy crypto must never be presented as secure, and no real keys or secrets may ever be handled.** Label demos **TOY**. Put pure isomorphic logic under `src/lib/core/` (no DOM, no Node-only APIs). There is no separate `*-core` package and no session/room worker.

## Domain

Glossary: [CONTEXT.md](./CONTEXT.md). Platform map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md). ADR: [0019](../../docs/adr/0019-q-day-pure-core-and-toy-crypto.md).

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w q-day
```

Port **5194** (wrangler proxy **6194**). Unit: `npm test -w q-day`. Smoke: `npm run test:e2e:smoke -w q-day`.

## Focused Cursor workspace

Open repo file [`q-day.code-workspace`](../../q-day.code-workspace) (File → Open Workspace from File…) to keep the sidebar and search on Q-Day + shared deps.
