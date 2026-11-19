import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import type { AdvanceSimulationPresentation } from '#lib/game/actions/types.js';
import type { BattleAnimationState } from '#lib/client/stores/battleAnimationStore.js';
import { battleAnimations, processNewBattleReplays } from '#lib/client/stores/battleAnimationStore.js';
import { ingestPresentationUi, resetPresentationUi } from '#lib/client/stores/presentationUiStore.js';
import { extractReplayIds, hasNewReplays } from '#lib/client/utils/eventProcessing.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';

let lastReplayIds: string[] = [];

/** Reset presentation tracking (tests / remount). */
export function resetSimulationPresentationTracking(): void {
    lastReplayIds = [];
    resetPresentationUi();
}

export function processSimulationPresentation(presentation?: AdvanceSimulationPresentation): void {
    if (!presentation) return;
    ingestPresentationUi(presentation);

    if (!presentation.battleReplays?.length) return;
    const replays = presentation.battleReplays;
    const currentReplayIds = extractReplayIds(replays);
    if (hasNewReplays(currentReplayIds, lastReplayIds)) {
        processNewBattleReplays(replays);
        lastReplayIds = currentReplayIds;
    }
}

/**
 * Hook that coordinates battle animations with game state
 * Manages replay processing and planet display states during battles
 */
export function useBattleCoordinator() {
    function hasAnimationAtPlanet(planetId: number, animations: Map<string, BattleAnimationState>): boolean {
        for (const anim of animations.values()) {
            if (anim.replay.planetId === planetId) {
                return true;
            }
        }
        return false;
    }

    function getDisplayPlanet(
        planet: GalacticGameStateData['planets'][number],
        animations: Map<string, BattleAnimationState>
    ) {
        for (const anim of animations.values()) {
            if (anim.replay.planetId === planet.id && anim.preBattlePlanetState) {
                if (anim.phase === 'outcome' || anim.phase === 'done') {
                    // Show this battle's result, not live planet (which may already
                    // include same-tick AI builds or later reinforcements).
                    const { replay } = anim;
                    const winnerIsNeutral =
                        replay.winnerId === null ||
                        replay.winnerId === GALACTIC_CONSTANTS.NEUTRAL_PLAYER_ID;
                    return {
                        ...planet,
                        ownerId: winnerIsNeutral ? null : replay.winnerId,
                        ships: replay.winnerShipsRemaining
                    };
                }
                return {
                    ...planet,
                    ownerId: anim.preBattlePlanetState.ownerId,
                    // Match battle overlay so planet label and dialog stay consistent.
                    ships: anim.displayedDefenderShips
                };
            }
        }
        return planet;
    }

    function processPresentation(presentation?: AdvanceSimulationPresentation): void {
        processSimulationPresentation(presentation);
    }

    function processReplays(currentGameState: GalacticGameStateData): void {
        const replays = currentGameState.recentBattleReplays ?? [];
        if (replays.length === 0) return;
        processSimulationPresentation({ battleReplays: replays });
    }

    return {
        battleAnimations,
        hasAnimationAtPlanet,
        getDisplayPlanet,
        processReplays,
        processPresentation
    };
}
