import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../types';
import { mergeClientMovementIntoBeatPlan } from './clientMovementIntent';
import { emptyBeatPlan, type PlayerBeatPlan } from './playerBeatPlan';

describe('mergeClientMovementIntoBeatPlan', () => {
    it('copies client movementIntent when beat plan movement is none', () => {
        const plan = emptyBeatPlan();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['w'] });
    });

    it('leaves beat plan movement when already set', () => {
        const plan: PlayerBeatPlan = { movement: { steps: ['n'] }, rolls: [] };
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['n'] });
    });

    it('copies client movementIntent when beat plan has empty steps object', () => {
        const plan: PlayerBeatPlan = { movement: { steps: [] }, rolls: [] };
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['w'] });
    });

    it('returns plan unchanged when batch has no movementIntent', () => {
        const plan = emptyBeatPlan();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Attack.'
            }
        ];
        expect(mergeClientMovementIntoBeatPlan(plan, messages)).toEqual(plan);
    });
});
