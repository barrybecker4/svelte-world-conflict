import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How it works',
        content: [
            'Submit a point estimate and a 90% confidence interval on a log scale.',
            'You score for accuracy (log distance) and for a tight interval that still contains the truth.',
            'Discuss estimates, then see the reveal and leaderboard.'
        ]
    }
];
