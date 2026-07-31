import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Place connected words',
        content: [
            'Drag tiles from your rack onto the board, then Submit. Drag tiles within the rack to rearrange them (does not cost a turn).',
            'Words must be at least 2 letters and connect to existing tiles (first play covers the center).',
            'All new words formed — including crosswords — must be valid.'
        ]
    },
    {
        title: 'Turns or all at once',
        content: [
            'Turn mode: classic one player at a time.',
            'Async mode: everyone may submit anytime. Private drafts stay hidden; first valid submit wins conflicts.',
            'Solo games always use async — try to maximize your score.'
        ]
    },
    {
        title: 'Blanks, pass, and exchange',
        content: [
            'Blank tiles can be any letter; they show that letter once played (worth 0 points).',
            'Pass skips scoring. Exchange trades selected rack tiles for new ones from the bag — click Exchange, select tiles, then Confirm (costs your turn in turn mode).',
            'Running out of time counts as a pass.'
        ]
    },
    {
        title: 'How the game ends',
        content: [
            'The game ends when the bag is empty and a player clears their rack (goes out), after every player has passed since the last play, or when the bag is empty and nobody has a legal play.',
            'If you go out, the face value of tiles left on opponents\' racks is subtracted from their scores and added to yours.',
            'If the game ends by passes/timeouts or no legal plays, each player loses the face value of tiles still on their rack. That penalty can make a score negative when leftover tiles are worth more than points scored.'
        ]
    },
    {
        title: 'Hints (optional)',
        content: [
            'If the host enables hints, you see the top 5 highest-scoring legal placements.',
            'Hover a play to preview it on the board; click to fill your private draft, click again to clear it — you still click Submit.'
        ]
    }
];
