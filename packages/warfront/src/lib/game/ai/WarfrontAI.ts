import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player, WarfrontState } from '$lib/game/entities/gameTypes';
import { getAiConfig, type AiDifficultyConfig } from '$lib/game/ai/aiDifficultyConfig';
import { buildView } from '$lib/game/ai/aiView';
import { manageEconomy } from '$lib/game/ai/aiEconomy';
import { manageProduction } from '$lib/game/ai/aiProduction';
import { manageResearch } from '$lib/game/ai/aiResearch';
import { manageArmy } from '$lib/game/ai/aiArmy';

/** Scripted state-machine commander; runs inside tickFrame so it is deterministic on every client. */
export function processWarfrontAI(state: WarfrontState): void {
    if (state.phase !== 'playing') return;

    for (const player of state.players) {
        if (!player.isAI || player.eliminated) continue;
        const config = getAiConfig(player.difficulty ?? 'medium');
        const intervalTicks = Math.max(1, Math.round(config.decisionIntervalSec * WARFRONT_CONSTANTS.TICK_RATE_HZ));
        if ((state.tick + player.slotIndex) % intervalTicks !== 0) continue;
        runAiPass(state, player, config);
    }
}

function runAiPass(state: WarfrontState, player: Player, config: AiDifficultyConfig): void {
    const view = buildView(state, player, config);
    if (!view.hq) return;

    manageEconomy(state, view);
    manageProduction(state, view);
    manageResearch(state, view);
    manageArmy(state, view);
}
