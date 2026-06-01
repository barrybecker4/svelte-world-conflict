import type { MapLandmarkKind, MapRegion, MapRegionAppearance } from '../map/types';

export type LevelKind = 'outdoor' | 'town' | 'dungeon';

export interface LevelDefinition {
    id: string;
    label: string;
    kind: LevelKind;
    startingRoomId: string;
    /** Feet per grid square (default 5 dungeon, 10 outdoor/town) */
    feetPerSquare?: number;
}

export interface RequiredRoom {
    levelId: string;
    roomId: string;
    label: string;
    appearance: MapRegionAppearance;
    widthFt: number;
    heightFt?: number;
    diameterFt?: number;
    /** When true, room must exist but placement may vary */
    optional?: boolean;
}

export interface RequiredAdjacency {
    levelId: string;
    from: string;
    to: string;
    connectionType?: 'door' | 'open' | 'secret' | 'stairs';
    direction?: 'n' | 's' | 'e' | 'w';
    /** When false, the edge exists on the map but cannot be crossed until changed. */
    passable?: boolean;
    /** Initial door/gate state; defaults from connectionType when omitted. */
    doorOpen?: boolean;
}

export interface RequiredLandmark {
    levelId: string;
    roomId: string;
    kind: MapLandmarkKind;
    orientation?: 'ns' | 'ew';
}

export interface LevelTransition {
    fromLevelId: string;
    fromRoomId: string;
    toLevelId: string;
    toRoomId: string;
    direction?: 'up' | 'down' | 'enter' | 'exit';
    label?: string;
}

export interface ContentBudget {
    minMonsters?: number;
    maxMonsters?: number;
    minTraps?: number;
    maxTraps?: number;
    minTreasure?: number;
    maxTreasure?: number;
    minPuzzles?: number;
    maxPuzzles?: number;
}

export interface ScenarioLevelConstraints {
    schemaVersion: 1;
    scenarioId: string;
    levels: LevelDefinition[];
    requiredRooms: RequiredRoom[];
    requiredAdjacencies: RequiredAdjacency[];
    requiredLandmarks?: RequiredLandmark[];
    levelTransitions: LevelTransition[];
    contentBudgets?: Partial<Record<string, ContentBudget>>;
}

export interface BlueprintRoom {
    id: string;
    label: string;
    appearance: MapRegionAppearance;
    /** Graph layout coordinates */
    x: number;
    y: number;
    widthFt: number;
    heightFt: number;
}

export interface BlueprintConnection {
    from: string;
    to: string;
    doorOpen?: boolean;
    secret?: boolean;
    direction?: 'n' | 's' | 'e' | 'w';
}

export type BlueprintEntityKind =
    | 'monster'
    | 'treasure'
    | 'trap'
    | 'puzzle'
    | 'landmark'
    | 'secretDoor'
    | 'tunnel'
    | 'structure';

export interface BlueprintEntity {
    id: string;
    kind: BlueprintEntityKind;
    roomId: string;
    label: string;
    count?: number;
    entityId?: string;
}

/** Pre-baked tile geometry for a level variant (skips procedural carving). */
export interface AuthoredTileGrid {
    width: number;
    height: number;
    tiles: number[];
    regions: Record<string, MapRegion>;
    /** Sorted "from|to" connection id → door tile */
    doorTiles?: Record<string, { x: number; y: number }>;
    /** entity id → marker tile position */
    entityTiles?: Record<string, { x: number; y: number }>;
}

export interface LevelBlueprint {
    levelId: string;
    generatedAt: number;
    seed: string;
    /** Static map bank variant id (e.g. "a") when authored */
    variantId?: string;
    /** Authored map schema version for tile grids */
    mapVersion?: number;
    /** When set, exploration map uses this grid instead of procedural carving */
    authoredTileGrid?: AuthoredTileGrid;
    rooms: BlueprintRoom[];
    connections: BlueprintConnection[];
    entities: BlueprintEntity[];
}

export type EntityRuntimeState =
    | 'hidden'
    | 'discovered'
    | 'active'
    | 'defeated'
    | 'looted'
    | 'disarmed'
    | 'solved'
    | 'opened';

export interface LevelRevealState {
    revealedRoomIds: string[];
    revealedBySlot: Record<string, string[]>;
    entityStates: Record<string, EntityRuntimeState>;
}

export interface CampaignLevelState {
    blueprint: LevelBlueprint;
    revealState: LevelRevealState;
    /** Selected static map variant when level was first generated */
    variantId?: string;
}

export interface CampaignLevelsState {
    activeLevelId: string;
    levelsById: Record<string, CampaignLevelState>;
    mode: 'blueprint' | 'incremental';
}
