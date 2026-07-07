import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Find a match',
        content: [
            'Select three cards on the board.',
            'For every trait — count, shape, color, and fill — the three cards must be all alike or all different.'
        ]
    },
    {
        title: 'Race your friends',
        content: [
            'There are no turns.',
            'Spot a valid triad and tap the cards first.',
            'The server awards the match to whoever claims it successfully.'
        ]
    },
    {
        title: 'Score and finish',
        content: [
            'Each valid match earns one point.',
            'Wrong guesses cost a point (never below zero).',
            'Play until the deck is gone and no matches remain.'
        ]
    }
];
