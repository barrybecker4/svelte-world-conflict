/** Default Workers AI narrative model (catalog id). Override via WORKERS_AI_NARRATIVE_MODEL. */
export const DEFAULT_NARRATIVE_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

/** Short label for chat log, e.g. `@cf/meta/llama-3.3-70b-instruct-fp8-fast` → `llama-3.3-70b-instruct-fp8-fast`. */
export function formatNarrativeModelLabel(modelId: string): string {
    const trimmed = modelId.trim();
    if (!trimmed) return trimmed;
    return trimmed.replace(/^@cf\/[^/]+\//, '') || trimmed;
}
