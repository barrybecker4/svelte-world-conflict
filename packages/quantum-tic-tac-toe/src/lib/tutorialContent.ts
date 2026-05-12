import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Goal',
        content: [
            'Win by getting <strong>three locked marks</strong> in a row — any row, column, or diagonal.',
            'Only <strong>locked</strong> (solid) marks count toward a win. Fainter marks are still entangled and do not count until the board settles.',
            'In the diagram, <strong>green borders</strong> show a winning row of locked marks (solid symbols with move numbers).',
            'For Allan Goff’s original version of the game, see <a href="https://en.wikipedia.org/wiki/Quantum_tic-tac-toe" target="_blank" rel="noopener noreferrer">Quantum tic-tac-toe on Wikipedia</a>.'
        ],
        image: '/tutorial/goal.svg',
        imageAlt: 'Board with three locked X marks in a row, highlighted as the winning line.'
    },
    {
        title: 'Linked pair each turn',
        content: [
            'Each turn you choose <strong>two different empty squares</strong> (nothing locked there yet).',
            'Your symbol appears in <strong>both</strong> squares with the <strong>same move number</strong>, and a <strong>link</strong> connects them — one quantum move spread across two cells until collapse.',
            'The diagram shows one linked pair: the same move number in both squares with the curved link between them.'
        ],
        image: '/tutorial/linked-pair.svg',
        imageAlt: 'Mini board showing one linked pair of X marks sharing move number 1.'
    },
    {
        title: 'What links look like',
        content: [
            'Curved lines on the board join squares that share a move number.',
            'Hover or focus a square to dim unrelated links so you can see which marks belong together.',
            'Link curves use <strong>red for X</strong> and <strong>blue for O</strong>, matching the live board.'
        ],
        image: '/tutorial/links-ui.svg',
        imageAlt: 'Board with colored link curves between entangled marks.'
    },
    {
        title: 'When a loop appears',
        content: [
            'If links ever form a <strong>closed loop</strong>, the board cannot stay split.',
            'The <strong>other</strong> player (who did <em>not</em> just complete the loop) picks one of <strong>two legal outcomes</strong>. That choice collapses entangled marks in a chain reaction.',
            'An <strong>amber dashed outline</strong> marks a closed loop in the diagram; the opponent then chooses how the board settles.'
        ],
        image: '/tutorial/loop.svg',
        imageAlt: 'Board sketch where links close a loop; highlighted for collapse.'
    },
    {
        title: 'Locking marks',
        content: [
            'After the loop is resolved, marks become <strong>locked</strong>: one symbol and number per square, with no links.',
            'Locked squares cannot take new marks. Play continues with normal linked-pair turns unless someone already has a winning row.'
        ],
        image: '/tutorial/lock.svg',
        imageAlt: 'Locked classical mark in one cell versus faint entangled marks.'
    },
    {
        title: 'Rare tie-break (two rows at once)',
        content: [
            'If both players complete a row of locked marks in the <strong>same</strong> settle step, rows are scored by their highest move number.',
            'The row whose peak move number is <strong>smaller</strong> earns <strong>1</strong> point; the other earns <strong>½</strong>. Higher total wins; the result panel shows the arithmetic.',
            'The diagram compares peak moves with <strong>6 &lt; 7</strong> as an example — your game will show the real numbers after settle.',
            'This follows Allan Goff’s table rule (see <a href="https://en.wikipedia.org/wiki/Quantum_tic-tac-toe" target="_blank" rel="noopener noreferrer">Wikipedia: Quantum tic-tac-toe</a>).'
        ],
        image: '/tutorial/scoring.svg',
        imageAlt: 'Diagram explaining tie-break scoring when two rows finish together.'
    },
    {
        title: 'Lobby tips',
        content: [
            '<strong>Play (Lobby)</strong> — join an open game.',
            '<strong>Configure New Game</strong> — create a room and share the game ID.',
            'You need the shared multiplayer worker running locally (same as other games in this repo).'
        ]
    }
];
