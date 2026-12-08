import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createGroverAttacker(hashBits: number): Attacker {
    const classical = 1 << hashBits;
    const quantum = Math.ceil(Math.sqrt(classical));
    let tries = 0;
    return {
        id: 'grover',
        estimatedCost(dial: ToyDial) {
            return Math.ceil(Math.sqrt(1 << dial.hashBits));
        },
        step(): AttackerStepResult {
            tries += 1;
            const done = tries >= quantum;
            return {
                done,
                forged: done,
                detail: `grover try ${tries}/${quantum}`,
                progress: Math.min(1, tries / quantum)
            };
        }
    };
}
