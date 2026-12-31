import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Objective',
        icon: '🧭',
        content: [
            'Empty your hand of <strong>Dilemma</strong> cards by getting answers that match your secret <strong>Reply</strong> (Yes, No, or Depends).'
        ]
    },
    {
        title: 'A turn',
        icon: '🃏',
        content: [
            'On your turn, pick a Dilemma from your hand and ask another player.',
            'They answer Yes, No, or Depends. <strong>Depends requires a written reason.</strong>',
            'If their answer matches your Reply, you discard that Dilemma. Otherwise you draw a replacement. You always draw a new Reply.',
            'A match shows a green check; a miss shows a red X. The asked Dilemma is discarded on a match; a miss draws a replacement.',
            'If nobody can challenge, the asking player continues when ready.'
        ]
    },
    {
        title: 'Challenges',
        icon: '⚖️',
        content: [
            'Anyone who thinks the answer was dishonest can challenge — with a written reason. Tap <strong>Accept</strong> if you are not challenging.',
            'If the answer matched your Reply, you are not asked to challenge. Other players may still challenge.',
            'When only one player still needs to challenge or accept, they have 20 seconds before the game auto-accepts them.',
            'The answering player writes a defense; you may add a short rebuttal.',
            'With three or more players, everyone except the answering player and the challenger votes <strong>Sincere</strong> or <strong>Bluff</strong>. The challenge itself counts as one Bluff vote. A tied vote is broken by the rule-based <strong>Judge</strong>. When exactly two players remain (including after someone leaves), the Judge issues every Challenge verdict.',
            'The loser receives a Dilemma from the winner. Players with one card left cannot challenge or be challenged.'
        ]
    },
    {
        title: 'Winning',
        icon: '🏆',
        content: [
            'First player to empty their hand <strong>by matching a Reply</strong> wins. You cannot win solely by giving away your last card in a challenge.'
        ]
    }
];
