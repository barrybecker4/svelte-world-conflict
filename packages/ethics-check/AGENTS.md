# Ethics Check

Package-scoped agent notes for [`packages/ethics-check`](./).

## Scope

- Prefer edits under `packages/ethics-check/` only.
- Touch `packages/multiplayer-framework` or `packages/shared-ui` only when Ethics Check needs a shared platform/UI change.
- Do not browse or modify other game packages unless explicitly asked.

## Domain

Glossary: [CONTEXT.md](./CONTEXT.md). Platform map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

Do not use the Scruples brand name or copy Scruples card text in player-facing copy or catalogs.

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w ethics-check
```

Port **5195** (wrangler proxy **6195**). Unit: `npm test -w ethics-check`. Smoke: `npm run test:e2e:smoke -w ethics-check`.

## Focused Cursor workspace

Open repo file [`ethics-check.code-workspace`](../../ethics-check.code-workspace) (File → Open Workspace from File…) to keep the sidebar and search on Ethics Check + shared deps.
