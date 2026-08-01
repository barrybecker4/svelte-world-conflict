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
            'Finish by clearing the deck, racing a timer, or being first to N matches — chosen when the game is created.'
        ]
    },
    {
        title: 'Hints while learning',
        content: [
            'Hosts can pick a hint level for the whole table.',
            'After a miss you always get coaching: which traits failed, and an example valid match when one exists.'
        ]
    }
];
