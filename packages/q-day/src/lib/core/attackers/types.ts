import type { ToyDial } from '../types';

export type AttackerId = 'brute-force' | 'shor' | 'grover' | 'reuse' | 'averaging' | 'lattice-reduction' | 'guesser';

export interface AttackerStepResult {
    done: boolean;
    forged: boolean;
    detail: string;
    progress: number;
}

export interface Attacker {
    id: AttackerId;
    estimatedCost(dial: ToyDial): number;
    step(): AttackerStepResult;
}
