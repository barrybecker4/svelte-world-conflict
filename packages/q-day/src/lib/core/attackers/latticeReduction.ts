import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createLatticeReductionAttacker(dimension: number): Attacker {
    let done = false;
    return {
        id: 'lattice-reduction',
        estimatedCost(dial: ToyDial) {
            const dim = dial.lattice.dimension;
            if (dim <= 2) return 1;
            // Teaching curve only — not a real BKZ cost model.
            return Math.pow(2, Math.max(0, dim - 2));
        },
        step(): AttackerStepResult {
            if (done) {
                return { done: true, forged: dimension <= 2, detail: 'idle', progress: 1 };
            }
            done = true;
            const forged = dimension <= 2;
            return {
                done: true,
                forged,
                detail: forged ? 'recovered short basis (2D)' : `cost explodes at dim=${dimension}`,
                progress: 1
            };
        }
    };
}
