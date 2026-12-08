import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createBruteForceAttacker(options: {
    hashBits: number;
    target: number;
    predicate: (candidate: number) => boolean;
}): Attacker {
    let candidate = 0;
    const maxExclusive = 1 << options.hashBits;
    return {
        id: 'brute-force',
        estimatedCost(dial: ToyDial) {
            return 1 << dial.hashBits;
        },
        step(): AttackerStepResult {
            if (candidate >= maxExclusive) {
                return {
                    done: true,
                    forged: false,
                    detail: 'exhausted',
                    progress: 1
                };
            }
            const value = candidate;
            candidate += 1;
            const forged = options.predicate(value);
            return {
                done: forged || candidate >= maxExclusive,
                forged,
                detail: `try ${value}`,
                progress: candidate / maxExclusive
            };
        }
    };
}
