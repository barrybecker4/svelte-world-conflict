import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Fill the grid',
        content: [
            'Complete the sudoku grid using digits 1–9 (9×9) or 1–9 and A–G (16×16).',
            'Each row, column, and box must contain every digit exactly once.',
            'Given cells cannot be changed.'
        ]
    },
    {
        title: 'Competitive vs collaborative',
        content: [
            'Competitive: each player has a private board — first to finish correctly wins.',
            'Collaborative: everyone works on one shared board. Each filled cell shows who entered it (pastel inset square), and the sidebar tracks live contribution %.',
            "In collaborative games, a teammate's correct digit cannot be cleared or overwritten — only they can change it."
        ]
    },
    {
        title: 'Validation',
        content: [
            'When enabled, each guess is checked automatically: correct digits turn dark green, wrong ones turn dark red.',
            'In collaborative games, only you see your wrong guesses — teammates see those cells as empty until someone enters the correct digit.',
            'You can also enable conflict hints so a wrong digit explains which row, column, or box already has that digit.',
            'Validation is optional and does not end the game.'
        ]
    },
    {
        title: 'Incorrect guesses',
        content: [
            'Games can limit incorrect guesses (5, 10, 20, or unlimited). Each wrong digit against the solution uses one.',
            'When you run out, you are eliminated. If every player is eliminated, the game ends and the solution is revealed.',
            'In multiplayer, eliminated players stop editing while others keep playing.'
        ]
    },
    {
        title: 'Candidates',
        content: [
            'When enabled, tap Candidates to show small digits in empty cells — each one that could still fit there.',
            'Candidates update as you fill the board. Only you see them; other players cannot.'
        ]
    },
    {
        title: 'Cell notes',
        content: [
            'When enabled, you can leave a short private note on an empty cell (hover the pencil icon, tap Notes, or press N).',
            'Notes stay on your device only. They clear when the cell is filled. Separate from Candidates.'
        ]
    }
];
