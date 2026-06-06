/**
 * Canonical Claude API model ids — update here only.
 * @see https://platform.claude.com/docs/en/about-claude/models/overview#latest-models-comparison
 */
export const CLAUDE_HAIKU_MODEL = 'claude-haiku-4-5-20251001';
export const CLAUDE_SONNET_MODEL = 'claude-sonnet-4-6';

/** Beat-plan, bookkeeping, and sheet-sync JSON calls when LLM_PROVIDER=claude. */
export const CLAUDE_STRUCTURED_MODEL = CLAUDE_HAIKU_MODEL;

/** Default Claude narrative model when no per-game model is stored. */
export const DEFAULT_CLAUDE_NARRATIVE_MODEL = CLAUDE_SONNET_MODEL;
