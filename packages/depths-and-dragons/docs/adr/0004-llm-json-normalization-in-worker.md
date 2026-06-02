---
status: accepted
---

# Normalize structured LLM envelopes in the session worker only

Provider payloads are normalized in `worker/llm` (`normalizeStructuredLlmResponse`, `parseStructuredResponse`) before Zod. Workers AI may wrap JSON in `{ "response": string | object }`; other wrapper keys fail fast. `@dnd/game-core` `parse*` functions expect schema-shaped objects—no envelope unwrapping or prose fallbacks there. Centralizing normalization at the worker seam keeps game-core parsers honest and avoids duplicating provider quirks across packages.

Agent notes: [AGENTS.md](../../AGENTS.md).
