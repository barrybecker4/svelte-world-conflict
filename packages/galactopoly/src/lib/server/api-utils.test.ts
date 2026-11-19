import { describe, it, expect } from 'vitest';
import { handleApiError, validatePlatform } from './api-utils';
import { createPlayerEvent } from '#lib/game/utils/playerEventFactory.js';
import { VersionConflictError, GAME_SERVER_UNREACHABLE_MESSAGE } from '#lib/server/storage/GameStateStoreClient.js';

describe('api-utils', () => {
    describe('createPlayerEvent', () => {
        it('returns object with id prefix pe-, timestamp, and all required fields', () => {
            const event = createPlayerEvent(1, 'Alice', 'rocket', 'pay-tax', 'Pays 100 credits');
            expect(event.id).toMatch(/^pe-\d+-[a-z0-9]+$/);
            expect(typeof event.timestamp).toBe('number');
            expect(event.playerSlotIndex).toBe(1);
            expect(event.playerName).toBe('Alice');
            expect(event.playerToken).toBe('rocket');
            expect(event.eventType).toBe('pay-tax');
            expect(event.message).toBe('Pays 100 credits');
        });
    });

    describe('handleApiError', () => {
        it('returns 409 and body with expected/actual for VersionConflictError', async () => {
            const err = new VersionConflictError('Version conflict', 1000, 2000);
            const res = handleApiError(err, 'save');
            expect(res.status).toBe(409);
            const body = (await res.json()) as {
                error: string;
                expectedLastUpdateAt: number;
                actualLastUpdateAt: number;
            };
            expect(body.error).toBe('Version conflict');
            expect(body.expectedLastUpdateAt).toBe(1000);
            expect(body.actualLastUpdateAt).toBe(2000);
        });

        it('returns 503 and friendly message for game server unreachable', async () => {
            const err = new Error(GAME_SERVER_UNREACHABLE_MESSAGE);
            const res = handleApiError(err, 'load');
            expect(res.status).toBe(503);
            const body = (await res.json()) as { error: string };
            expect(body.error).toBe(GAME_SERVER_UNREACHABLE_MESSAGE);
        });

        it('returns 400 and error message for generic Error', async () => {
            const err = new Error('Something broke');
            const res = handleApiError(err, 'load');
            expect(res.status).toBe(400);
            const body = (await res.json()) as { error: string };
            expect(body.error).toBe('Something broke');
        });

        it('returns 500 and Unknown error for non-Error throw', async () => {
            const res = handleApiError('string throw', 'validate');
            expect(res.status).toBe(500);
            const body = (await res.json()) as { error: string };
            expect(body.error).toBe('Unknown error');
        });
    });

    describe('validatePlatform', () => {
        it('returns error response when platform is undefined', () => {
            const res = validatePlatform(undefined);
            expect(res).not.toBeNull();
            expect(res!.status).toBe(500);
            expect(res!.json).toBeDefined();
        });

        it('returns error response when GALACTOPOLY_KV is missing', () => {
            const res = validatePlatform({ env: {} } as App.Platform);
            expect(res).not.toBeNull();
            expect(res!.status).toBe(500);
        });

        it('returns null when GALACTOPOLY_KV is set', () => {
            const res = validatePlatform({
                env: { GALACTOPOLY_KV: {} }
            } as unknown as App.Platform);
            expect(res).toBeNull();
        });
    });
});
