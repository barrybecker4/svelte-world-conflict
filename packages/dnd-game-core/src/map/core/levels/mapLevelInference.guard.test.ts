import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Ratchet: map level inference must not add NL intent regexes on labels.
 * Vertical floors use bookkeeping discover.levelDelta.
 */
describe('mapLevelInference NL intent guard', () => {
    it('does not add new *_PATTERN constants in map/core/levels', () => {
        const dir = join(dirname(fileURLToPath(import.meta.url)));
        const found: string[] = [];
        for (const file of readdirSync(dir)) {
            if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
            const source = readFileSync(join(dir, file), 'utf8');
            for (const m of source.matchAll(/\bconst (\w+_PATTERN)\s*=/g)) {
                found.push(`${file}:${m[1]}`);
            }
        }
        expect(found, `Remove or allowlist: ${found.join(', ')}`).toEqual([]);
    });
});
