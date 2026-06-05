import { DEFAULT_NARRATIVE_MODEL } from './display/chat/modelLabel';

export const CONFIGURABLE_NARRATIVE_MODELS = [
    { id: DEFAULT_NARRATIVE_MODEL, label: 'llama-3.1-8b-instruct-fast' }
] as const;

const ALLOWED_IDS = new Set<string>(CONFIGURABLE_NARRATIVE_MODELS.map((m) => m.id));

export function parseConfigurableNarrativeModel(raw: unknown): string | undefined {
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (!s) return undefined;
    return ALLOWED_IDS.has(s) ? s : undefined;
}

export const DEFAULT_CONFIGURABLE_NARRATIVE_MODEL = CONFIGURABLE_NARRATIVE_MODELS[0]!.id;
