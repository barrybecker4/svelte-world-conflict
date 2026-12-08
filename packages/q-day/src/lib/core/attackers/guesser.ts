import type { SeededRandom } from '../random/seededRandom';
import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

export function createGuesserAttacker(
    challengeBits: number,
    random: SeededRandom,
    verifyGuess: (guess: number) => boolean
): Attacker {
    let attempts = 0;
    const space = 1 << Math.max(challengeBits, 1);
    return {
        id: 'guesser',
        estimatedCost(dial: ToyDial) {
            return 1 << Math.max(dial.challengeBits, 1);
        },
        step(): AttackerStepResult {
            attempts += 1;
            const guess = random.nextInt(space);
            const forged = verifyGuess(guess);
            return {
                done: forged || attempts >= space * 4,
                forged,
                detail: `guess=${guess}`,
                progress: Math.min(1, attempts / space)
            };
        }
    };
}
