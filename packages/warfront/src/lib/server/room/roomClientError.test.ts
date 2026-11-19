import { describe, expect, it } from 'vitest';
import { ApiError } from '#lib/server/api-utils.js';
import { apiErrorFromRoomFailure } from './roomClientError';

describe('apiErrorFromRoomFailure', () => {
    it('maps 4xx labeled failures', () => {
        const error = new Error('WarfrontRoom resign failed (404): missing');
        const mapped = apiErrorFromRoomFailure(error, 'WarfrontRoom');
        expect(mapped).toBeInstanceOf(ApiError);
        expect(mapped?.status).toBe(404);
        expect(mapped?.message).toBe(error.message);
    });

    it('maps 400 labeled failures', () => {
        const mapped = apiErrorFromRoomFailure(
            new Error('WarfrontRoom resign failed (400): bad slot'),
            'WarfrontRoom'
        );
        expect(mapped?.status).toBe(400);
    });

    it('maps 500 labeled failures', () => {
        const mapped = apiErrorFromRoomFailure(
            new Error('WarfrontRoom resign failed (500): boom'),
            'WarfrontRoom'
        );
        expect(mapped?.status).toBe(500);
    });

    it('returns null for non-matching errors', () => {
        expect(apiErrorFromRoomFailure(new Error('network down'), 'WarfrontRoom')).toBeNull();
        expect(apiErrorFromRoomFailure('string', 'WarfrontRoom')).toBeNull();
    });

    it('ignores other labels', () => {
        expect(
            apiErrorFromRoomFailure(new Error('TankBattleRoom resign failed (404): x'), 'WarfrontRoom')
        ).toBeNull();
    });
});
