---
status: accepted
---

# Cloudflare Workers, Durable Objects, and KV for multiplayer

Production multiplayer runs on Cloudflare Workers with Durable Objects for WebSocket sessions and coordination, and KV (via framework storage adapters) for durable game records and fallbacks. Games deploy as Cloudflare Pages (SvelteKit) plus the shared websocket worker. We chose this stack for serverless scaling, edge proximity, and a single vendor for compute, realtime, and key-value storage; moving to self-hosted Node or another cloud would be a multi-package migration, not a dependency swap.

See [ARCHITECTURE.md](../../ARCHITECTURE.md) and [CLAUDE.md](../../CLAUDE.md) for deployment commands.
