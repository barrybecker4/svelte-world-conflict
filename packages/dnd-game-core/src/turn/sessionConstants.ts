export const DEBOUNCE_MS = 2000;
/** Words buffered before each streamed token WebSocket message */
export const NARRATIVE_TOKEN_BATCH_WORDS = 20;
/** Workers AI defaults max_tokens to 256; DM narration needs more headroom */
export const DM_NARRATIVE_MAX_TOKENS = 2048;
/** Max wait for the LLM to emit the first narrative token */
export const DM_FIRST_TOKEN_TIMEOUT_MS = 90_000;
/** Max wall time for the full DM narrative stream */
export const DM_TURN_TIMEOUT_MS = 180_000;
/** Client-side watchdog if no dmNarrativeEnd after this (slightly above server total) */
export const DM_CLIENT_WATCHDOG_MS = DM_TURN_TIMEOUT_MS + 15_000;
