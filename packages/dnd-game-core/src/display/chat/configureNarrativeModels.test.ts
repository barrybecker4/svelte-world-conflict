import { describe, expect, it } from 'vitest';
import {
    CLAUDE_HAIKU_MODEL,
    CLAUDE_SONNET_MODEL
} from './claudeModels';
import {
    CONFIGURABLE_NARRATIVE_MODELS,
    DEFAULT_CONFIGURABLE_NARRATIVE_MODEL,
    parseConfigurableNarrativeModel
} from './configureNarrativeModels';
import { DEFAULT_NARRATIVE_MODEL } from './modelLabel';

describe('parseConfigurableNarrativeModel', () => {
    it('returns allowlisted model id', () => {
        expect(parseConfigurableNarrativeModel(DEFAULT_NARRATIVE_MODEL)).toBe(
            DEFAULT_NARRATIVE_MODEL
        );
    });

    it('returns allowlisted Claude model ids', () => {
        expect(parseConfigurableNarrativeModel(CLAUDE_HAIKU_MODEL)).toBe(CLAUDE_HAIKU_MODEL);
        expect(parseConfigurableNarrativeModel(CLAUDE_SONNET_MODEL)).toBe(CLAUDE_SONNET_MODEL);
    });

    it('returns undefined for unknown model', () => {
        expect(parseConfigurableNarrativeModel('@cf/meta/llama-3.3-70b-instruct-fp8-fast')).toBe(
            undefined
        );
    });

    it('returns undefined for empty or non-string input', () => {
        expect(parseConfigurableNarrativeModel('')).toBeUndefined();
        expect(parseConfigurableNarrativeModel('   ')).toBeUndefined();
        expect(parseConfigurableNarrativeModel(null)).toBeUndefined();
        expect(parseConfigurableNarrativeModel(undefined)).toBeUndefined();
    });
});

describe('CONFIGURABLE_NARRATIVE_MODELS', () => {
    it('default matches sole entry', () => {
        expect(DEFAULT_CONFIGURABLE_NARRATIVE_MODEL).toBe(CONFIGURABLE_NARRATIVE_MODELS[0]!.id);
    });
});
