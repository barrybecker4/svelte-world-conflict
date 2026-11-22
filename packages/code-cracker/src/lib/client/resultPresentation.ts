import { SOUNDS, type SoundType } from './audio/sounds';

export type ResultOutcome = 'victory' | 'defeat' | 'cracked';

export interface ResultPresentationInput {
    isMaster: boolean;
    localWon: boolean;
    winnerName: string;
}

export interface ResultPresentation {
    title: string;
    outcome: ResultOutcome;
    body: string;
    fanfare: SoundType | null;
}

/** Copy and fanfare for the end-of-match dialog, by viewer role. */
export function resultPresentation(input: ResultPresentationInput): ResultPresentation {
    if (input.isMaster) {
        return {
            title: 'Code Cracked',
            outcome: 'cracked',
            body: `${input.winnerName} cracked the secret.`,
            fanfare: null
        };
    }
    if (input.localWon) {
        return {
            title: 'Victory',
            outcome: 'victory',
            body: 'You cracked the secret.',
            fanfare: SOUNDS.GAME_WON
        };
    }
    return {
        title: 'Defeat',
        outcome: 'defeat',
        body: `${input.winnerName} cracked the secret.`,
        fanfare: SOUNDS.GAME_LOST
    };
}
