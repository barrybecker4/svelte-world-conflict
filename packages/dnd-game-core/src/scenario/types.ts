import type { MapRegionAppearance } from '../map/types';

export interface ScenarioStartingLocation {
    id: string;
    label: string;
    x?: number;
    y?: number;
    appearance?: MapRegionAppearance;
}

export interface ScenarioObjective {
    id: string;
    title: string;
    description: string;
}

export interface ScenarioOutcomes {
    success: string;
    failure: string;
}

export interface ScenarioFailureCondition {
    id: string;
    description: string;
}

/** Deterministic checks before primaryComplete may apply (server-enforced). */
export interface PrimaryCompletionGate {
    /** Party activeLevelId must be one of these (e.g. surface levels after escaping a dungeon). */
    requiredActiveLevelIds?: string[];
    /** At least one occupied PC position must be one of these room ids. */
    requiredRoomIds?: string[];
    /** At least one PC inventory item id or name must contain this substring (case-insensitive). */
    requiredInventoryContains?: string;
}

export interface Scenario {
    id: string;
    title: string;
    systemPromptIntro: string;
    openingNarration: string;
    suggestedClasses: string[];
    lorePackId: string;
    recommendedPartySize: number;
    startingLocation?: ScenarioStartingLocation;
    /** When true, levels are pre-generated from constraint packs and revealed selectively */
    useBlueprintLevels?: boolean;
    /** Logical level id where the scenario begins (defaults to startingLocation id's level) */
    startingLevelId?: string;
    primaryObjective: ScenarioObjective;
    subquestObjectives: ScenarioObjective[];
    outcomes: ScenarioOutcomes;
    failureConditions: ScenarioFailureCondition[];
    primaryCompletionGate?: PrimaryCompletionGate;
}

export interface ScenarioObjectiveProgress {
    primaryComplete: boolean;
    subquestsComplete: string[];
    revealedObjectiveIds: string[];
    /** Player-added objectives from OOC table requests (not in scenario JSON) */
    customObjectives?: ScenarioObjective[];
    outcome?: 'success' | 'failure';
    epilogueDelivered?: boolean;
}
