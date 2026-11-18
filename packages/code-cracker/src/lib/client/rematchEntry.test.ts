import { describe, expect, it } from 'vitest';
import { rematchDestinationId } from './rematchEntry';

describe('rematchDestinationId', () => {
    it('navigates using rematchGameId from the rematch API', () => {
        expect(
            rematchDestinationId({
                rematchGameId: 'cc-next',
                created: true,
                game: { gameId: 'cc-next' }
            })
        ).toBe('cc-next');
    });

    it('does not treat a payload that only has gameId as a rematch target', () => {
        expect(rematchDestinationId({ gameId: 'cc-same' })).toBeNull();
    });

    it('ignores a blank rematch id', () => {
        expect(rematchDestinationId({ rematchGameId: '   ' })).toBeNull();
    });
});
