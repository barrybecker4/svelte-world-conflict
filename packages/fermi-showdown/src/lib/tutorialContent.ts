import type { TutorialCard } from 'shared-ui';
import fermiSliderTutorialUrl from '#lib/assets/fermi-slider-tutorial.svg?url';
import { buildScoringTutorialBullets } from '#lib/game/scoringExplain.js';
import {
    ACCURACY_LOG_PENALTY,
    ACCURACY_MAX,
    INTERVAL_ALPHA,
    INTERVAL_LOSS_SCALE,
    INTERVAL_MAX,
    INTERVAL_MISS_MULTIPLIER
} from '#lib/game/scoringSpec.js';

const INTERVAL_PCT = Math.round((1 - INTERVAL_ALPHA) * 100);

const FIRST_SLIDER_BULLET = `Submit a <strong>point estimate</strong> and a <strong>${INTERVAL_PCT}% interval</strong> (low–high) on a log scale.<figure style="margin:0"><img src="${fermiSliderTutorialUrl}" width="660" height="168" decoding="async" loading="lazy" alt="Log-scale estimator: symmetric 90 percent interval Low and High around central Estimate thumb; teal band shows declared range." style="margin-top:0.75rem;display:block;width:100%;max-height:clamp(110px,min(28vh,200px));height:auto;object-fit:contain;border-radius:12px;border:2px solid rgba(96,165,250,0.35);background:rgba(15,23,42,0.92);box-shadow:0 6px 20px rgba(0,0,0,0.35)" /></figure>`;

const scoringBullets = buildScoringTutorialBullets();

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How to play',
        content: [
            FIRST_SLIDER_BULLET,
            `Low and high are always equally far from your estimate in <strong>log space</strong> (order-of-magnitude symmetry).`,
            `Your ${INTERVAL_PCT}% band means: over many similar questions, you believe the true answer would fall inside this range about <strong>${INTERVAL_PCT} times in 100</strong>. The game scores that claim with the <strong>Winkler interval score</strong> at α = ${INTERVAL_ALPHA}.`,
            'Each round: estimate → discuss → reveal and leaderboard.'
        ]
    },
    {
        title: `Accuracy (up to ${ACCURACY_MAX})`,
        content: [
            scoringBullets[0],
            `Think in <strong>orders of magnitude</strong> (factors of 10): each factor-of-10 error on the log scale costs ${ACCURACY_LOG_PENALTY} points.`,
            'This part usually matters most for your round total.'
        ]
    },
    {
        title: `Interval — Winkler (up to ${INTERVAL_MAX})`,
        content: [
            scoringBullets[1],
            scoringBullets[2],
            `On a <strong>hit</strong> (truth inside low–high), a <strong>narrower</strong> band has smaller loss S and more points. A band about <strong>four orders of magnitude</strong> wide (10⁴× from low to high) scores about 0 interval points (40 − ${INTERVAL_LOSS_SCALE}×4).`,
            scoringBullets[3],
            `Unlike a hard “miss = zero” rule, Winkler gives a <strong>graded</strong> penalty when you barely miss: +${INTERVAL_MISS_MULTIPLIER}× the orders of magnitude outside the band, added to band width.`
        ]
    },
    {
        title: 'Round total',
        content: [
            `Each round adds up to <strong>${ACCURACY_MAX + INTERVAL_MAX}</strong> points: accuracy + interval.`,
            'Tradeoff: a very tight band scores more when it hits, but misses cost heavily through the Winkler penalty.',
            'Running totals accumulate across rounds; highest total wins.'
        ]
    }
];
