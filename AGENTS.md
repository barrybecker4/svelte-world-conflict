# Project

This monorepo hosts multiple multiplayer games (SvelteKit 2, Svelte 5, TypeScript, Tailwind 4) on Cloudflare Pages/Workers/Durable Objects, sharing [`packages/multiplayer-framework`](packages/multiplayer-framework). Repo overview and commands: [CLAUDE.md](./CLAUDE.md). Domain map: [CONTEXT-MAP.md](./CONTEXT-MAP.md).

## Package AGENTS.md inheritance

Some tools load `AGENTS.md` hierarchically. This repo uses **package-scoped** instruction files—not a single merged document for every package.

| File | Applies when working in |
| ---- | ----------------------- |
| [AGENTS.md](./AGENTS.md) (this file) | Repo root / cross-package work |
| [packages/depths-and-dragons/AGENTS.md](packages/depths-and-dragons/AGENTS.md) | Depths & Dragons (and `@dnd/game-core` rules called out there) |
| [packages/mastery-quest/AGENTS.md](packages/mastery-quest/AGENTS.md) | Mastery Quest |
| [packages/code-cracker/AGENTS.md](packages/code-cracker/AGENTS.md) | Code Cracker |
| [packages/q-day/AGENTS.md](packages/q-day/AGENTS.md) | Q-Day |
| [packages/conscious-call/AGENTS.md](packages/conscious-call/AGENTS.md) | Conscious Call |

**Rules:**

1. Prefer the **nearest** `AGENTS.md` under the package directory you are editing.
2. Package files are **siblings**: Depths instructions do not apply to Mastery Quest, and vice versa.
3. For monorepo-wide workflow (build, deploy, shared framework), use this root file and [CLAUDE.md](./CLAUDE.md).
4. Do not consolidate package-specific LLM/state rules into the root—keep them next to the code they govern.

Most packages have no `AGENTS.md`; they rely on [CLAUDE.md](./CLAUDE.md), package `CONTEXT.md`, and ADRs under `docs/adr/`.
