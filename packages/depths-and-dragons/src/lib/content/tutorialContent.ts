import type { TutorialCard } from 'shared-ui';
import { SRD_RULES_URL } from '#lib/config/gameBranding.js';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How it works',
        content: [
            'Create or join a table from the lobby. One player hosts the adventure and picks the scenario.',
            'When every seat is filled, the AI game master opens the story. Play is async: post speech, actions, or out-of-character notes anytime.',
            'Character sheets update as the game master narrates. Pause the table if you need a break; anyone can resume later.'
        ]
    },
    {
        title: 'Tips',
        content: [
            'Use clear action posts for combat and exploration. OOC (out of character) Ask lines are for table talk and rules questions.',
            'To split up, describe it in an action (e.g. “Barry goes east while Withers goes west”). To reunite, return to a rendezvous and say you wait to regroup.',
            `Rulings use the <a href="${SRD_RULES_URL}" target="_blank" rel="noopener noreferrer">D&amp;D 5e System Reference Document (SRD)</a>. Keep party goals in mind when you act.`
        ]
    }
];
