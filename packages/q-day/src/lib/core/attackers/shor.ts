import { schnorrPublicFromSecret, SCHNORR_ORDER } from '../schemes/schnorr';
import type { ToyDial } from '../types';
import type { Attacker, AttackerStepResult } from './types';

/** Toy Shor: recovers Schnorr secret by exhaustive search in the tiny group (one conceptual step). */
export function createShorAttacker(publicPoint: number): Attacker {
    let done = false;
    let secret: number | null = null;
    return {
        id: 'shor',
        estimatedCost(_dial: ToyDial) {
            return 1;
        },
        step(): AttackerStepResult {
            if (done) {
                return {
                    done: true,
                    forged: secret !== null,
                    detail: secret === null ? 'failed' : `secret=${secret}`,
                    progress: 1
                };
            }
            for (let scalar = 1; scalar <= SCHNORR_ORDER; scalar++) {
                if (schnorrPublicFromSecret(scalar) === publicPoint) {
                    secret = scalar;
                    break;
                }
            }
            done = true;
            return {
                done: true,
                forged: secret !== null,
                detail: secret === null ? 'failed' : `secret=${secret}`,
                progress: 1
            };
        }
    };
}
