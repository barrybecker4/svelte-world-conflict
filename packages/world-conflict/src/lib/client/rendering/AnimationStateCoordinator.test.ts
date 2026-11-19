/**
 * Unit tests for AnimationStateCoordinator
 * Tests conquest animation state preserves soldier who stayed home at source
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { AnimationStateCoordinator } from './AnimationStateCoordinator';
import type { GameStateData, Soldier } from '#lib/game/entities/gameTypes.js';

describe('AnimationStateCoordinator', () => {
    let coordinator: AnimationStateCoordinator;

    beforeEach(() => {
        coordinator = new AnimationStateCoordinator();
    });

    describe('createConquestAnimationState', () => {
        it('includes stayed-home soldiers and surviving attackers at source', () => {
            const sourceRegion = 0;
            const targetRegion = 1;

            const stayedHomeSoldier: Soldier = { i: 1 };
            const attackingSoldiers: Soldier[] = Array.from({ length: 8 }, (_, j) => ({
                i: j + 2,
                attackedRegion: targetRegion
            }));

            const currentAnimationState = {
                soldiersByRegion: {
                    [sourceRegion]: [stayedHomeSoldier, ...attackingSoldiers],
                    [targetRegion]: []
                },
                ownersByRegion: { [sourceRegion]: 0, [targetRegion]: 0 }
            } as unknown as GameStateData;

            const targetSoldiersInFinal: Soldier[] = attackingSoldiers.map(s => ({ ...s, attackedRegion: undefined }));

            const finalGameState = {
                soldiersByRegion: {
                    [sourceRegion]: [stayedHomeSoldier],
                    [targetRegion]: targetSoldiersInFinal
                },
                ownersByRegion: { [sourceRegion]: 0, [targetRegion]: 0 }
            } as unknown as GameStateData;

            const result = (coordinator as any).createConquestAnimationState(
                currentAnimationState,
                finalGameState,
                sourceRegion,
                targetRegion,
                targetSoldiersInFinal
            );

            const sourceSoldiers = result.soldiersByRegion[sourceRegion] || [];
            expect(sourceSoldiers.length).toBe(9);

            const stayedHome = sourceSoldiers.filter((s: Soldier) => s.movingToRegion === undefined);
            const movingToTarget = sourceSoldiers.filter((s: Soldier) => s.movingToRegion === targetRegion);

            expect(stayedHome.length).toBe(1);
            expect(stayedHome[0].i).toBe(1);
            expect(movingToTarget.length).toBe(8);
        });
    });
});
