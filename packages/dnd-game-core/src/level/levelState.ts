/** Canonical facade for **Level** / **Blueprint** runtime (generation, reveal, transitions). See IMPORTS.md. */
export {
    type BlueprintLevelTransitionTarget,
    applyBlueprintLevelTransition,
    resolveLevelTransition
} from './runtime/blueprintLevelTransition';

export {
    scenarioUsesBlueprintLevels,
    ensureCampaignLevelsState,
    getActiveLevelState,
    ensureLevelGenerated,
    switchActiveLevel
} from './generation/levelGeneration';

export {
    addRoomsToRevealState,
    projectActiveBlueprintMap,
    revealRoomInActiveLevel,
    updateEntityStateInActiveLevel,
    persistBlueprintDoorStates,
    hydrateCampaignLevels,
    allKnownRoomIds,
    isBlueprintMode
} from './runtime/levelReveal';
