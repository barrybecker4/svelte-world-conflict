import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Players and board',
        content: [
            'Barricade is for <strong>2 players</strong>. You can play another person or the computer.',
            'Inspired by Philip Slater\'s classic <strong>Blockade</strong> board game (Lakeside, 1970s). This is an unofficial fan variant — see <a href="/ATTRIBUTION.md" target="_blank" rel="noopener noreferrer">attribution</a>.',
            'The board is <strong>14 rows by 11 columns</strong>. Each player has <strong>2 pawns</strong>.',
            'Seat 0 is amber and starts on the near homes. Seat 1 is cyan and starts on the far homes.'
        ]
    },
    {
        title: 'Moving a pawn',
        content: [
            'On your turn, move one of your pawns <strong>1 or 2 squares orthogonally</strong> (up, down, left, or right).',
            'You may instead move <strong>1 square diagonally</strong> when at least one elbow is open: one of the two two-step paths around the corner is clear.',
            'You cannot land on another pawn, except an opponent pawn that is already standing on your home.'
        ]
    },
    {
        title: 'Walls',
        content: [
            'After the pawn move, place <strong>one wall</strong>. Walls are unlimited.',
            'A wall covers two edges, either horizontal or vertical, and may not overlap or cross a wall that is already there.',
            'A wall is illegal if it would leave either player with fewer than four pawn-to-home paths.',
            'If <strong>no legal wall</strong> remains, that step is skipped and the turn ends.',
            'After you have moved, press <strong>Escape</strong> to skip the wall and end your turn. Escape does not skip the pawn move.'
        ]
    },
    {
        title: 'Winning',
        content: [
            'Land on an <strong>opponent home</strong> and you win immediately. The wall step is skipped.',
            'You can also resign from the side panel. Your opponent wins, and either of you can offer a rematch.'
        ]
    },
    {
        title: 'Computer',
        content: [
            'The computer plays a full turn: pawn, then a wall when one is legal.',
            '<strong>Easy</strong> looks ahead 1 move, <strong>Medium</strong> 2 moves, and <strong>Hard</strong> 3 moves.',
            'If no wall can be placed, the computer ends the turn without searching for one.'
        ]
    }
];
