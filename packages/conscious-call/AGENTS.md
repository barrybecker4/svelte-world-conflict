# Conscious Call

Package-scoped agent notes for [`packages/conscious-call`](./).

## Scope

- Prefer edits under `packages/conscious-call/` only.
- Touch `packages/multiplayer-framework` or `packages/shared-ui` only when Conscious Call needs a shared platform/UI change.
- Do not browse or modify other game packages unless explicitly asked.

## Domain

Glossary: [CONTEXT.md](./CONTEXT.md). Platform map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Do not use the Scruples brand name or copy Scruples card text in player-facing copy or catalogs.

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w conscious-call
```

Port **5195** (wrangler proxy **6195**). Unit: `npm test -w conscious-call`. Smoke: `npm run test:e2e:smoke -w conscious-call`.

## Focused Cursor workspace

Open repo file [`conscious-call.code-workspace`](../../conscious-call.code-workspace) (File → Open Workspace from File…) to keep the sidebar and search on Conscious Call + shared deps.
