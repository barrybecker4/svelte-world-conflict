import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Ratchet: new NL intent regexes on player/DM text must not be added without an
 * explicit allowlist update and architecture review. Prefer LLM structured JSON.
 */
describe('partyLayoutFromText NL intent guard', () => {
    it('does not add new *_PATTERN constants for chat/narrative intent', () => {
        const path = join(dirname(fileURLToPath(import.meta.url)), 'partyLayoutFromText.ts');
        const source = readFileSync(path, 'utf8');
        const found = [...source.matchAll(/\bconst (\w+_PATTERN)\s*=/g)].map(m => m[1]!);
        /** Beat-plan split actionText only (splitPlanHasGeographicDivergence) — not player chat. */
        const allowed = new Set([
            'GEO_DIRECTION_PATTERN',
            'GEO_MOVE_PATTERN',
            'GEO_PASSAGE_PATTERN',
            'GEO_ENTER_PATTERN'
        ]);
        const unexpected = found.filter(name => !allowed.has(name));
        expect(unexpected, `Remove or allowlist: ${unexpected.join(', ')}`).toEqual([]);
    });
});
