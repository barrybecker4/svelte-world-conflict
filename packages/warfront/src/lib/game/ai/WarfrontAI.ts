import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { getAiConfig, type AiDifficultyConfig } from '#lib/game/ai/aiDifficultyConfig.js';
import { buildView } from '#lib/game/ai/aiView.js';
import { manageEconomy } from '#lib/game/ai/aiEconomy.js';
import { manageProduction } from '#lib/game/ai/aiProduction.js';
import { manageResearch } from '#lib/game/ai/aiResearch.js';
import { manageArmy } from '#lib/game/ai/aiArmy.js';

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
