import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Objective',
        icon: '🎯',
        content: [
            'Get <strong>three of your marks</strong> in a row (horizontal, vertical, or diagonal) before your opponent.'
        ]
    },
    {
        title: 'How to play',
        icon: '✋',
        content: [
            '<strong>Play (Lobby)</strong> – Join an existing game or see open games.',
            '<strong>Configure New Game</strong> – Create a new game and share the 4-character room code so a friend can join.',
            'Take turns placing <strong>X</strong> or <strong>O</strong> on the 3×3 grid. First to get three in a row wins; a full board with no winner is a draw.'
        ]
    }
];
