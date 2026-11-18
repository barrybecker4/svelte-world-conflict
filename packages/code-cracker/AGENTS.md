# Code Cracker

Package-scoped agent notes for [`packages/code-cracker`](./).

## Scope

- Prefer edits under `packages/code-cracker/` only.
- Touch `packages/multiplayer-framework` or `packages/shared-ui` only when Code Cracker needs a shared platform/UI change.
- Do not browse or modify other game packages unless explicitly asked.

## Domain

Glossary: [CONTEXT.md](./CONTEXT.md). Platform map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w code-cracker
```

Port **5193**. Unit: `npm test -w code-cracker`. Smoke: `npm run test:e2e:smoke -w code-cracker`.

## Focused Cursor workspace

Open repo file [`code-cracker.code-workspace`](../../code-cracker.code-workspace) (File → Open Workspace from File…) to keep the sidebar and search on Code Cracker + shared deps.
