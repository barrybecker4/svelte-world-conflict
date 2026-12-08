import { describe, expect, it, vi } from 'vitest';

vi.mock('shared-ui', () => ({
    generateShortGameId: (prefix: string) => `${prefix}-abcdef012345`
}));

import { generateGameId } from './api-utils';

describe('api-utils', () => {
    it('generateGameId uses qd- prefix via generateShortGameId', () => {
        expect(generateGameId()).toBe('qd-abcdef012345');
    });
});
