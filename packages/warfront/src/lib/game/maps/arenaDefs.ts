export type ArenaId = 'dustbowl' | 'frostRift' | 'cinderfields';

export type ArenaTheme = 'desert' | 'frozen' | 'volcanic';

export interface BlockedCircle {
    kind: 'circle';
    /** Fractions of arena width/height (0..1) so defs are size-independent. */
    fx: number;
    fy: number;
    /** Radius as fraction of arena width. */
    fr: number;
}

export interface BlockedRect {
    kind: 'rect';
    fx: number;
    fy: number;
    fw: number;
    fh: number;
}

export type BlockedFeature = BlockedCircle | BlockedRect;

export interface MineZone {
    fx: number;
    fy: number;
    /** Zone radius as fraction of arena width. */
    fr: number;
    /** Number of mines scattered inside. */
    count: number;
}

export interface ArenaDef {
    id: ArenaId;
    name: string;
    theme: ArenaTheme;
    description: string;
    /** Grid size in cells. */
    cols: number;
    rows: number;
    minPlayers: number;
    maxPlayers: number;
    /** Impassable terrain, mirrored/symmetric by hand. */
    features: BlockedFeature[];
    /** Spawn points as fractions; first N used for N players. */
    spawns: Array<{ fx: number; fy: number }>;
    /** Zones where mines are randomly scattered (beyond the 2 guaranteed per spawn). */
    mineZones: MineZone[];
}

export const ARENAS: Record<ArenaId, ArenaDef> = {
    dustbowl: {
        id: 'dustbowl',
        name: 'Dustbowl',
        theme: 'desert',
        description: 'Small open desert. Fast expansions, faster rushes. Best for 2-3 players.',
        cols: 100,
        rows: 75,
        minPlayers: 1,
        maxPlayers: 3,
        features: [
            { kind: 'circle', fx: 0.5, fy: 0.5, fr: 0.06 },
            { kind: 'circle', fx: 0.3, fy: 0.72, fr: 0.035 },
            { kind: 'circle', fx: 0.7, fy: 0.28, fr: 0.035 }
        ],
        spawns: [
            { fx: 0.12, fy: 0.15 },
            { fx: 0.88, fy: 0.85 },
            { fx: 0.12, fy: 0.85 }
        ],
        mineZones: [
            { fx: 0.5, fy: 0.22, fr: 0.1, count: 3 },
            { fx: 0.5, fy: 0.78, fr: 0.1, count: 3 },
            { fx: 0.26, fy: 0.5, fr: 0.09, count: 2 },
            { fx: 0.74, fy: 0.5, fr: 0.09, count: 2 }
        ]
    },
    frostRift: {
        id: 'frostRift',
        name: 'Frost Rift',
        theme: 'frozen',
        description: 'A frozen canyon split by impassable rifts. Hold the chokepoints. 2-4 players.',
        cols: 140,
        rows: 105,
        minPlayers: 1,
        maxPlayers: 4,
        features: [
            // Central rift with two gaps
            { kind: 'rect', fx: 0.47, fy: 0.0, fw: 0.06, fh: 0.3 },
            { kind: 'rect', fx: 0.47, fy: 0.4, fw: 0.06, fh: 0.2 },
            { kind: 'rect', fx: 0.47, fy: 0.7, fw: 0.06, fh: 0.3 },
            // Horizontal side rifts
            { kind: 'rect', fx: 0.1, fy: 0.47, fw: 0.22, fh: 0.06 },
            { kind: 'rect', fx: 0.68, fy: 0.47, fw: 0.22, fh: 0.06 },
            // Corner boulders
            { kind: 'circle', fx: 0.3, fy: 0.24, fr: 0.03 },
            { kind: 'circle', fx: 0.7, fy: 0.76, fr: 0.03 }
        ],
        spawns: [
            { fx: 0.1, fy: 0.12 },
            { fx: 0.9, fy: 0.88 },
            { fx: 0.9, fy: 0.12 },
            { fx: 0.1, fy: 0.88 }
        ],
        mineZones: [
            { fx: 0.5, fy: 0.35, fr: 0.06, count: 2 },
            { fx: 0.5, fy: 0.65, fr: 0.06, count: 2 },
            { fx: 0.25, fy: 0.5, fr: 0.07, count: 2 },
            { fx: 0.75, fy: 0.5, fr: 0.07, count: 2 },
            { fx: 0.5, fy: 0.08, fr: 0.08, count: 2 },
            { fx: 0.5, fy: 0.92, fr: 0.08, count: 2 }
        ]
    },
    cinderfields: {
        id: 'cinderfields',
        name: 'Cinderfields',
        theme: 'volcanic',
        description: 'Sprawling volcanic wasteland with a mine-rich outer ring. Up to 6 players.',
        cols: 200,
        rows: 150,
        minPlayers: 1,
        maxPlayers: 6,
        features: [
            // Central caldera
            { kind: 'circle', fx: 0.5, fy: 0.5, fr: 0.075 },
            // Lava pools ringing the center
            { kind: 'circle', fx: 0.32, fy: 0.32, fr: 0.03 },
            { kind: 'circle', fx: 0.68, fy: 0.32, fr: 0.03 },
            { kind: 'circle', fx: 0.32, fy: 0.68, fr: 0.03 },
            { kind: 'circle', fx: 0.68, fy: 0.68, fr: 0.03 },
            { kind: 'circle', fx: 0.5, fy: 0.2, fr: 0.025 },
            { kind: 'circle', fx: 0.5, fy: 0.8, fr: 0.025 },
            { kind: 'rect', fx: 0.18, fy: 0.48, fw: 0.08, fh: 0.04 },
            { kind: 'rect', fx: 0.74, fy: 0.48, fw: 0.08, fh: 0.04 }
        ],
        spawns: [
            { fx: 0.08, fy: 0.5 },
            { fx: 0.92, fy: 0.5 },
            { fx: 0.28, fy: 0.1 },
            { fx: 0.72, fy: 0.9 },
            { fx: 0.72, fy: 0.1 },
            { fx: 0.28, fy: 0.9 }
        ],
        mineZones: [
            { fx: 0.5, fy: 0.5, fr: 0.13, count: 4 },
            { fx: 0.5, fy: 0.06, fr: 0.12, count: 3 },
            { fx: 0.5, fy: 0.94, fr: 0.12, count: 3 },
            { fx: 0.12, fy: 0.22, fr: 0.07, count: 2 },
            { fx: 0.88, fy: 0.22, fr: 0.07, count: 2 },
            { fx: 0.12, fy: 0.78, fr: 0.07, count: 2 },
            { fx: 0.88, fy: 0.78, fr: 0.07, count: 2 }
        ]
    }
};

export const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];
export const DEFAULT_ARENA_ID: ArenaId = 'frostRift';
