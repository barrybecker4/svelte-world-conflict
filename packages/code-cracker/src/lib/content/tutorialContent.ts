import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Roles',
        content: [
            'One player is the <strong>Master</strong> who locks a secret color pattern. Colors may repeat in the secret (for example Blue, Gold, Red, Blue).',
            'Everyone else is a <strong>Guesser</strong> racing to crack that pattern on a private board.'
        ]
    },
    {
        title: 'Guessing',
        content: [
            'Click each position and pick a color from the menu. Fill every position, then <strong>Submit</strong> (Guessers) or <strong>Lock secret</strong> (Master). The Master (or auto-score timer) scores each guess row.',
            '<strong>Traditional</strong> scoring shows black/white counts. <strong>Enhanced scoring</strong> borders each peg.',
            'If the host enables <strong>Consistency check</strong>, use <strong>Validate</strong> to see whether your draft could be the Secret given prior scores — then adjust before Submit.'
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
