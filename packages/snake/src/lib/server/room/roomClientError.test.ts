import { describe, expect, it } from 'vitest';
import { ApiError } from '#lib/server/api/index.js';
import { apiErrorFromRoomFailure } from './roomClientError';

describe('apiErrorFromRoomFailure', () => {
    it('maps 4xx labeled failures', () => {
        const error = new Error('SnakeRoom resign failed (404): missing');
        const mapped = apiErrorFromRoomFailure(error, 'SnakeRoom');
        expect(mapped).toBeInstanceOf(ApiError);
        expect(mapped?.status).toBe(404);
        expect(mapped?.message).toBe(error.message);
    });

    it('maps 400 labeled failures', () => {
        const mapped = apiErrorFromRoomFailure(
            new Error('SnakeRoom resign failed (400): bad slot'),
            'SnakeRoom'
        );
        expect(mapped?.status).toBe(400);
    });

    it('returns null for non-matching errors', () => {
        expect(apiErrorFromRoomFailure(new Error('network down'), 'SnakeRoom')).toBeNull();
        expect(apiErrorFromRoomFailure('string', 'SnakeRoom')).toBeNull();
    });

    it('ignores other labels', () => {
        expect(
            apiErrorFromRoomFailure(new Error('WarfrontRoom resign failed (404): x'), 'SnakeRoom')
        ).toBeNull();
    });
});
