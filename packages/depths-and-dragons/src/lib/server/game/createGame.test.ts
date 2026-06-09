import { describe, expect, it } from 'vitest';
import { parseCreateGameBody } from './createGame';

const validSetup = {
    characterName: 'Aria',
    race: 'Human' as const,
    charClass: 'Fighter' as const,
    gender: 'Female' as const
};

describe('parseCreateGameBody', () => {
    it('rejects missing player name', () => {
        const result = parseCreateGameBody({ playerSetup: validSetup });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.status).toBe(400);
            expect(result.error).toBe('Player name is required');
        }
    });

    it('rejects invalid character setup', () => {
        const result = parseCreateGameBody({ playerName: 'Host', playerSetup: undefined });
        expect(result.ok).toBe(false);
    });

    it('rejects unknown scenario', () => {
        const result = parseCreateGameBody({
            playerName: 'Host',
            playerSetup: validSetup,
            scenarioId: 'nonexistent-scenario'
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error).toMatch(/Unknown scenario/);
    });

    it('parses valid body with defaults', () => {
        const result = parseCreateGameBody({
            playerName: 'Host',
            playerSetup: validSetup,
            claimId: 'claim-1'
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.claimId).toBe('claim-1');
            expect(result.maxPlayers).toBeGreaterThan(0);
            expect(result.difficulty).toBeTruthy();
        }
    });

    it('rejects invalid narrative model', () => {
        const result = parseCreateGameBody({
            playerName: 'Host',
            playerSetup: validSetup,
            narrativeModel: 'not-a-real-model'
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error).toBe('Invalid narrative model');
    });
});
