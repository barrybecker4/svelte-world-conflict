import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'What this is',
        icon: '🔐',
        content: [
            '<strong>Q-Day</strong> teaches how post-quantum <strong>signatures</strong> work — not encryption. The signature is what stops someone else from spending coins they do not own.'
        ]
    },
    {
        title: 'Toy, always honest',
        icon: '🧪',
        content: [
            'Everything here is a <strong>TOY</strong>: tiny parameters, breakable on purpose. Screens show real sizes next to the toy ones when it helps.',
            'Never treat these demos as secure cryptography. No real keys or secrets are used.'
        ]
    },
    {
        title: 'How to play',
        icon: '✋',
        content: [
            '<strong>Solo Campaign</strong> — short levels introducing each scheme and attacker.',
            '<strong>Lab</strong> — free-play visuals and dials for every toy scheme.',
            '<strong>Practice</strong> — offline Migrate Before Q-Day with AI teammates (same reducer as multiplayer).',
            '<strong>Co-op Migrate Before Q-Day</strong> — team up in the lobby to protect a shared portfolio before the quantum clock runs out.'
        ]
    }
];
