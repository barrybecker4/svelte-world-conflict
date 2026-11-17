# Masterbrain

Package-scoped agent notes for [`packages/masterbrain`](./).

## Scope

- Prefer edits under `packages/masterbrain/` only.
- Touch `packages/multiplayer-framework` or `packages/shared-ui` only when Masterbrain needs a shared platform/UI change.
- Do not browse or modify other game packages unless explicitly asked.

## Domain

Glossary: [CONTEXT.md](./CONTEXT.md). Platform map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w masterbrain
```

Port **5193**. Unit: `npm test -w masterbrain`. Smoke: `npm run test:e2e:smoke -w masterbrain`.

## Focused Cursor workspace

Open repo file [`masterbrain.code-workspace`](../../masterbrain.code-workspace) (File → Open Workspace from File…) to keep the sidebar and search on Masterbrain + shared deps.
