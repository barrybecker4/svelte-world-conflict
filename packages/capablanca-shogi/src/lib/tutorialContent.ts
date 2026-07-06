import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'The Board',
        icon: '♟',
        content: [
            'Played on a <strong>10×8 board</strong> (10 files a–j, 8 ranks) — two columns wider than standard chess.',
            'Each side has the standard pieces plus two unique Capablanca pieces: the <strong>Archbishop</strong> and the <strong>Chancellor</strong>.',
            'The back row is <strong>randomised every game</strong>: bishops always land on opposite colours, and the king always starts between the two rooks.',
            'White plays from rank 1 (bottom), Black from rank 8 (top). Click a piece to see its legal moves highlighted, then click a destination to move. You can also <strong>drag and drop</strong> pieces.',
            "Goal: <strong>capture the opponent's King</strong> (Shogi rule — no checkmate, the king must actually be taken)."
        ]
    },
    {
        title: 'The Archbishop  (A)',
        icon: '♗',
        content: [
            'The Archbishop combines the <strong>Bishop</strong> and the <strong>Knight</strong> in one piece.',
            '<strong>Gold squares</strong> in the diagram show bishop-range diagonals — any number of squares diagonally, blocked by pieces in the way.',
            '<strong>Green squares</strong> show the eight knight leaps — an L-shape (2+1) that <em>jumps over</em> any intervening pieces.',
            'The Archbishop alone can force checkmate against a lone king, making it nearly as powerful as the Queen.',
            'Captured Archbishops go to your <em>hand</em> and can be dropped back onto the board (see Shogi Drops).'
        ],
        image: '/images/archbishop-moves.svg',
        imageAlt:
            'Archbishop move diagram: gold diagonals (bishop range) plus green L-shapes (knight leaps) from the centre square'
    },
    {
        title: 'The Chancellor  (C)',
        icon: '♜',
        content: [
            'The Chancellor combines the <strong>Rook</strong> and the <strong>Knight</strong> in one piece.',
            '<strong>Gold squares</strong> show rook-range lines — any number of squares horizontally or vertically, blocked by pieces in the way.',
            '<strong>Green squares</strong> show the eight knight leaps, which jump over any pieces.',
            "On the wide 10×8 board the Chancellor's long rook reach is especially powerful in open files.",
            'Like all captured pieces in this game, a captured Chancellor can be dropped back as your own.'
        ],
        image: '/images/chancellor-moves.svg',
        imageAlt:
            'Chancellor move diagram: gold cross lines (rook range) plus green L-shapes (knight leaps) from the centre square'
    },
    {
        title: 'Shogi Drops',
        icon: '✋',
        content: [
            "When you capture an opponent's piece it goes into your <strong>hand</strong>, shown in the capture pool at the top or bottom of the screen.",
            'On your turn you may <strong>drop</strong> any piece from your hand onto any empty square instead of moving a piece on the board.',
            'Click a piece in your hand to select it (it highlights); legal drop squares glow on the board. Click a destination to drop.',
            '<strong>Drop restrictions:</strong> pawns may not be dropped onto a file that already has one of your pawns, and a pawn drop that immediately wins the game (pawn-drop checkmate) is forbidden.',
            'Drops create powerful tactical threats — a well-timed Chancellor drop into the centre can be decisive.'
        ]
    },
    {
        title: 'Pawn Promotion & Special Rules',
        icon: '⬆',
        content: [
            'When a pawn reaches the <strong>far rank</strong> (rank 8 for White, rank 1 for Black) it must be <strong>promoted</strong>.',
            'A modal appears letting you choose any non-king piece — Queen, Chancellor, Archbishop, Rook, Bishop, or Knight. You can promote to a second Queen even if your original Queen is still on the board.',
            '<strong>Castling</strong> works as in Fischer Random Chess: the king slides to the standard castling destination square (c1/g1 for White, c8/g8 for Black) and the rook jumps to the other side, regardless of their starting columns.',
            '<strong>Threefold repetition</strong> and <strong>stalemate</strong> result in a draw.',
            'Remember — there is no checkmate. Keep hunting the king; the game only ends when it is <em>captured</em>.'
        ]
    }
];
