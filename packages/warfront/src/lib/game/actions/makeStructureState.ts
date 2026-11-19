import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { StructureState } from '#lib/game/entities/gameTypes.js';

export interface MakeStructureStateArgs {
    id: string;
    owner: number;
    type: StructureTypeId;
    x: number;
    y: number;
    hp: number;
    buildProgress: number;
    mineId?: string | null;
    blockedCells?: number[];
}

/** Shared structure defaults for placement and match start. */
export function makeStructureState(args: MakeStructureStateArgs): StructureState {
    return {
        id: args.id,
        owner: args.owner,
        type: args.type,
        x: args.x,
        y: args.y,
        hp: args.hp,
        buildProgress: args.buildProgress,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: args.mineId ?? null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: args.blockedCells ?? [],
        shieldPool: 0,
        shieldQuietTicks: 0
    };
}
