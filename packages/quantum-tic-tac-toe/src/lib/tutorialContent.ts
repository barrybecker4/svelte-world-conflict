import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Goal',
        icon: 'G',
        content: [
            'Win with <strong>three locked marks</strong> in a row (row, column, or diagonal). Only <strong>locked</strong> (final) marks count — faint “tied-together” marks are not finished yet.'
        ],
        image: '/tutorial/goal.svg'
    },
    {
        title: 'Linked pair each turn',
        icon: 'P',
        content: [
            'On your turn you pick <strong>two different empty squares</strong> (no locked mark there yet). Your symbol goes in <strong>both</strong> squares with the <strong>same move number</strong>, and those squares are <strong>linked</strong> — like a single move stretched across two places until the board settles.'
        ],
        image: '/tutorial/linked-pair.svg'
    },
    {
        title: 'What links look like',
        icon: 'V',
        content: [
            'Curves on the board show which squares share the same move number. Hover a square to dim other links — it is easier to see which marks belong together.'
        ],
        image: '/tutorial/links-ui.svg'
    },
    {
        title: 'When a loop appears',
        icon: 'L',
        content: [
            'If links ever form a <strong>closed loop</strong>, the board cannot stay “split” anymore. The <strong>other</strong> player (who did <em>not</em> just complete the loop) chooses one of <strong>two legal outcomes</strong>. That choice locks many marks at once in a chain reaction.'
        ],
        image: '/tutorial/loop.svg'
    },
    {
        title: 'Locking marks',
        icon: 'K',
        content: [
            'After a loop is resolved, affected marks become <strong>locked</strong>: one symbol + number per square, no longer linked. Locked squares cannot receive new marks. The game then continues with normal linked-pair turns unless someone already has a winning row of locks.'
        ],
        image: '/tutorial/lock.svg'
    },
    {
        title: 'Rare tie-break (two rows at once)',
        icon: 'S',
        content: [
            'Sometimes both players complete a row of locked marks in the <strong>same</strong> settle step. Each row earns points: the row whose <strong>highest move number is smaller</strong> scores <strong>1</strong> point; the other scores <strong>½</strong>. Higher total points wins. The result panel spells out the numbers.',
            'This mirrors Allan Goff’s table rule (see <a href="https://en.wikipedia.org/wiki/Quantum_tic-tac-toe" target="_blank" rel="noopener noreferrer">Wikipedia: Quantum tic-tac-toe</a>).'
        ],
        image: '/tutorial/scoring.svg'
    },
    {
        title: 'Lobby tips',
        icon: 'H',
        content: [
            '<strong>Play (Lobby)</strong> — join an open game.',
            '<strong>Configure New Game</strong> — create a room and share the game ID.',
            'You need the shared multiplayer worker running locally (same as other games in this repo).'
        ]
    }
];
