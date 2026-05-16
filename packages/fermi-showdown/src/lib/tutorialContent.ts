import type { TutorialCard } from 'shared-ui';
import fermiSliderTutorialUrl from '$lib/assets/fermi-slider-tutorial.svg?url';

const FIRST_SLIDER_BULLET = `Submit a point estimate and a 90% confidence interval on a log scale.<figure style="margin:0"><img src="${fermiSliderTutorialUrl}" width="660" height="168" decoding="async" loading="lazy" alt="Log-scale estimator: symmetric 90 percent interval Low and High around central Estimate thumb; teal band shows declared range." style="margin-top:0.75rem;display:block;width:100%;max-height:clamp(110px,min(28vh,200px));height:auto;object-fit:contain;border-radius:12px;border:2px solid rgba(96,165,250,0.35);background:rgba(15,23,42,0.92);box-shadow:0 6px 20px rgba(0,0,0,0.35)" /></figure>`;

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How it works',
        content: [
            FIRST_SLIDER_BULLET,
            'Most of your score comes from point-estimate accuracy (log distance); a smaller share rewards a tight interval that still contains the truth.',
            'Discuss estimates, then see the reveal and leaderboard.'
        ]
    }
];
