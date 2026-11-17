import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Roles',
        content: [
            'One player is the <strong>Master</strong> who locks a secret color pattern.',
            'Everyone else is a <strong>Guesser</strong> racing to crack that pattern on a private board.'
        ]
    },
    {
        title: 'Guessing',
        content: [
            'Fill every position, then <strong>Submit</strong>. The Master (or auto-score timer) scores the row.',
            '<strong>Traditional</strong> scoring shows black/white counts. <strong>Easy scoring</strong> borders each peg.'
        ]
    },
    {
        title: 'Winning',
        content: [
            'First Guesser to match the secret wins. Hit the max guesses without solving and you are eliminated.',
            'If every Guesser is eliminated, the match ends with no winner.'
        ]
    }
];
