import { forgeableMessages, type WotsSignature } from '../wots';
import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createReuseAttacker(signatures: WotsSignature[], bits = 4): Attacker {
    let done = false;
    return {
        id: 'reuse',
        estimatedCost(_dial: ToyDial) {
            return signatures.length >= 2 ? 1 : Number.POSITIVE_INFINITY;
        },
        step(): AttackerStepResult {
            if (done) {
                return { done: true, forged: false, detail: 'idle', progress: 1 };
            }
            done = true;
            const forgeable = forgeableMessages(signatures, bits);
            const forged = forgeable.length > 1;
            return {
                done: true,
                forged,
                detail: `forgeable=${forgeable.length}`,
                progress: 1
            };
        }
    };
}
