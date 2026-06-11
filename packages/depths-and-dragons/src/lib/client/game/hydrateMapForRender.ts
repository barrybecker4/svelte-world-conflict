import type { GameRecord } from '@dnd/game-core/types';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { hydrateCampaignLevels } from '@dnd/game-core/level/levelState';
import { prepareExplorationMapForRender } from '@dnd/game-core/map/explorationMap';

export function hydrateMapForRender(game: GameRecord): void {
    const map = game.dnd.explorationMap;
    if (!map) return;
    const scenario = getScenarioById(game.dnd.scenarioId);
    const levels = game.dnd.campaignLevels;
    if (scenario && levels?.activeLevelId && levels.levelsById[levels.activeLevelId]) {
        hydrateCampaignLevels(game, scenario);
    }
    if (game.dnd.explorationMap) {
        prepareExplorationMapForRender(game.dnd.explorationMap);
    }
}
