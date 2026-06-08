import { describe, expect, it } from 'vitest';
import { mergeSceneUrlPatch } from './pickForwardMapState';

describe('mergeSceneUrlPatch', () => {
    it('adds missing thread urls without overwriting existing art', () => {
        expect(
            mergeSceneUrlPatch(
                { main: 'https://example.com/crypt.jpeg' },
                { main: 'https://example.com/entrance.jpeg', side: 'https://example.com/side.jpeg' }
            )
        ).toEqual({
            main: 'https://example.com/crypt.jpeg',
            side: 'https://example.com/side.jpeg'
        });
    });

    it('skips empty patch urls', () => {
        expect(mergeSceneUrlPatch({ main: 'https://example.com/a.jpeg' }, { main: '  ' })).toEqual({
            main: 'https://example.com/a.jpeg'
        });
    });
});
