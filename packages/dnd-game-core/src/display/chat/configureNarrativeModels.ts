import { CLAUDE_HAIKU_MODEL, CLAUDE_SONNET_MODEL } from './claudeModels';
import { DEFAULT_NARRATIVE_MODEL } from './modelLabel';

export { CLAUDE_HAIKU_MODEL, CLAUDE_SONNET_MODEL } from './claudeModels';

export const CONFIGURABLE_NARRATIVE_MODELS = [
    {
        id: DEFAULT_NARRATIVE_MODEL,
        label: 'llama-3.1-8b-instruct-fast',
        hint: 'Workers AI — free tier, fastest, lower quality.'
    },
    {
        id: CLAUDE_HAIKU_MODEL,
        label: 'Claude Haiku 4.5',
        hint: 'Anthropic API key required — fast and affordable, good quality.'
    },
    {
        id: CLAUDE_SONNET_MODEL,
        label: 'Claude Sonnet 4.6',
        hint: 'Anthropic API key required — best DM prose quality.'
    }
] as const;

const ALLOWED_IDS = new Set<string>(CONFIGURABLE_NARRATIVE_MODELS.map((m) => m.id));

export function parseConfigurableNarrativeModel(raw: unknown): string | undefined {
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (!s) return undefined;
    return ALLOWED_IDS.has(s) ? s : undefined;
}

export const DEFAULT_CONFIGURABLE_NARRATIVE_MODEL = CONFIGURABLE_NARRATIVE_MODELS[0]!.id;
