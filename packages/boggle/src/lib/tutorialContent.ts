import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Find words on the board',
        content: [
            'Words must be at least 3 letters.',
            'Each letter must come from a cube adjacent to the previous one (including diagonally).',
            'You cannot reuse the same cube in one word.'
        ]
    },
    {
        title: 'Qu and Th tiles',
        content: ['Some cubes show Qu or Th as a single tile.', 'When you type a word, use QU or TH for those letters.']
    },
    {
        title: 'Enter words as you find them',
        content: [
            'Drag across letters with a finger or mouse; the word appears in the input, and releasing adds it.',
            'Or tap letters on the board in order, or type a word in the text box.',
            'Press Enter or tap Add to submit a tapped or typed word. Press Delete/Backspace or tap the last letter again to undo one step.',
            'Invalid words are rejected with a short message.',
            'Keep adding words until the timer runs out.'
        ]
    },
    {
        title: 'Scoring',
        content: [
            '3–4 letters: 1 point. 5 letters: 2. 6 letters: 3. 7 letters: 5. 8+ letters: 11.',
            'If two or more players find the same word, nobody scores it.'
        ]
    }
];
