export const DEFAULT_MAX_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 1;
/** Abandoned lobbies (PENDING) and idle ACTIVE games without explicit pause */
export const ABANDONED_RETENTION_MS = 24 * 60 * 60 * 1000;
/** @deprecated Use ABANDONED_RETENTION_MS */
export const STALE_GAME_TIMEOUT_MS = ABANDONED_RETENTION_MS;
/** Explicitly paused games (status PAUSED) held for 2 weeks */
export const PAUSED_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
export const CHAT_TAIL_MAX = 50;
export const CHAT_HISTORY_PROMPT_MAX = 12;
export const RECENT_EVENTS_PROMPT_MAX = 8;
export const COMPRESS_EVENT_THRESHOLD = 20;
export const DEBOUNCE_MS = 2000;
/** Words buffered before each streamed token WebSocket message */
export const NARRATIVE_TOKEN_BATCH_WORDS = 10;
/** Workers AI defaults max_tokens to 256; DM narration needs more headroom */
export const DM_NARRATIVE_MAX_TOKENS = 2048;
/** Max wait for the LLM to emit the first narrative token */
export const DM_FIRST_TOKEN_TIMEOUT_MS = 90_000;
/** Max wall time for the full DM narrative stream */
export const DM_TURN_TIMEOUT_MS = 180_000;
/** Client-side watchdog if no dmNarrativeEnd after this (slightly above server total) */
export const DM_CLIENT_WATCHDOG_MS = DM_TURN_TIMEOUT_MS + 15_000;
export const PLAYER_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#9333ea', '#0891b2'];
