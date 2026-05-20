import type { TutorialCard } from 'shared-ui';

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'How it works',
        content: [
            'Create or join a table from the lobby. One player hosts the adventure and picks the scenario.',
            'When every seat is filled, the AI Dungeon Master opens the story. Play is async: post speech, actions, or out-of-character notes anytime.',
            'Character sheets update as the DM narrates. Pause the table if you need a break; anyone can resume later.'
        ]
    },
    {
        title: 'Tips',
        content: [
            'Use clear action posts for combat and exploration. OOC (out of character) Ask lines are for table talk and rules questions.',
            'To split up, describe it in an action (e.g. “Barry goes east while Withers goes west”). To reunite, return to a rendezvous and say you wait to regroup.',
            'The DM uses the D&D 5e SRD for rulings. Keep party goals in mind when you act.'
        ]
    }
];
