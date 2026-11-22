import { describe, expect, it } from 'vitest';
import { SOUNDS } from './audio/sounds';
import { resultPresentation } from './resultPresentation';

describe('resultPresentation', () => {
    it('shows Code Cracked with neutral copy and no fanfare for the Master', () => {
        expect(
            resultPresentation({
                isMaster: true,
                localWon: false,
                winnerName: 'AI (Hard)'
            })
        ).toEqual({
            title: 'Code Cracked',
            outcome: 'cracked',
            body: 'AI (Hard) cracked the secret.',
            fanfare: null
        });
    });

    it('shows Victory for the solving Guesser', () => {
        expect(
            resultPresentation({
                isMaster: false,
                localWon: true,
                winnerName: 'Ada'
            })
        ).toEqual({
            title: 'Victory',
            outcome: 'victory',
            body: 'You cracked the secret.',
            fanfare: SOUNDS.GAME_WON
        });
    });

    it('shows Defeat for other Guessers', () => {
        expect(
            resultPresentation({
                isMaster: false,
                localWon: false,
                winnerName: 'Ada'
            })
        ).toEqual({
            title: 'Defeat',
            outcome: 'defeat',
            body: 'Ada cracked the secret.',
            fanfare: SOUNDS.GAME_LOST
        });
    });
});
