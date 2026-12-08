import { averageSecretEstimate, type Vec2 } from '../schemes/mlDsa';
import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createAveragingAttacker(
    samples: Array<{ challenge: number; response: Vec2 }>,
    secret: Vec2,
    tolerance = 0.75
): Attacker {
    let done = false;
    return {
        id: 'averaging',
        estimatedCost(_dial: ToyDial) {
            return samples.length;
        },
        step(): AttackerStepResult {
            if (done) {
                return { done: true, forged: false, detail: 'idle', progress: 1 };
            }
            done = true;
            const estimate = averageSecretEstimate(samples);
            const closeX = Math.abs(estimate[0] - secret[0]) < tolerance;
            const closeY = Math.abs(estimate[1] - secret[1]) < tolerance;
            const forged = closeX && closeY;
            return {
                done: true,
                forged,
                detail: `estimate=(${estimate[0].toFixed(2)}, ${estimate[1].toFixed(2)})`,
                progress: 1
            };
        }
    };
}
