import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How it works',
        content: [
            'Submit a point estimate and a 90% confidence interval on a log scale.',
            'Most of your score comes from point-estimate accuracy (log distance); a smaller share rewards a tight interval that still contains the truth.',
            'Discuss estimates, then see the reveal and leaderboard.'
        ]
    }
];
