export type ArenaId = 'saltFlats' | 'dustbowl' | 'frostRift' | 'cinderfields' | 'rivergate';

export type ArenaTheme = 'desert' | 'salt' | 'frozen' | 'volcanic' | 'wetland';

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

/** Rivers that split the arena; bridges are mid-spoke dry gaps. */
export interface WaterLayout {
    /** Radius of the dry hub; adjacent river ends join just outside this. */
    dryCenterFr: number;
    /** River half-width as fraction of arena width. */
    riverHalfWidthFr: number;
    /** Bridge center distance from map center as fraction of arena width. */
    bridgeRadiusFr: number;
    /** Half-length of bridge gap along the spoke (deck thickness; fraction of width). */
    bridgeHalfLenFr: number;
    /** Half-width of bridge gap across the river (must clear banks; fraction of width). */
    bridgeHalfWidthFr: number;
    /** Meander amplitude as fraction of arena width (0 = straight). */
    meanderAmpFr?: number;
    /** Number of full sine cycles along each river. */
    meanderCycles?: number;
    /**
     * Spoke angles in degrees (from +x, CCW). Rivers run from dry center to beyond
     * the map edge so wedges stay sealed.
     */
    spokeAnglesDeg: number[];
}

/** Visual/path bridge deck spanning a river (world coords). */
export interface BridgeSpan {
    x: number;
    y: number;
    /** Radians — long axis across the river (bank to bank). */
    angle: number;
    /** Deck length across the water. */
    length: number;
    /** Deck thickness along the river. */
    width: number;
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
    /** Optional rivers / bridges (Rivergate). */
    water?: WaterLayout;
    /** Spawn points as fractions; first N used for N players. */
    spawns: Array<{ fx: number; fy: number }>;
    /** Zones where mines are randomly scattered (beyond the 2 guaranteed per spawn). */
    mineZones: MineZone[];
}

/** Six hex-ring spawn positions at radius `r` from center (fractional). */
function hexSpawns(r: number): Array<{ fx: number; fy: number }> {
    const out: Array<{ fx: number; fy: number }> = [];
    for (let i = 0; i < 6; i++) {
        const rad = (i * 60 * Math.PI) / 180;
        // Scale Y so the ring is circular in world space on non-square maps.
        out.push({ fx: 0.5 + Math.cos(rad) * r, fy: 0.5 + Math.sin(rad) * r * (160 / 120) });
    }
    return out;
}

export const ARENAS: Record<ArenaId, ArenaDef> = {
    saltFlats: {
        id: 'saltFlats',
        name: 'Salt Flats',
        theme: 'salt',
        description: 'Tiny open salt plain. Nowhere to hide. Best for 1v1.',
        cols: 70,
        rows: 52,
        minPlayers: 1,
        maxPlayers: 2,
        features: [
            { kind: 'circle', fx: 0.5, fy: 0.5, fr: 0.05 },
            { kind: 'circle', fx: 0.35, fy: 0.65, fr: 0.028 }
        ],
        spawns: [
            { fx: 0.14, fy: 0.18 },
            { fx: 0.86, fy: 0.82 }
        ],
        mineZones: [
            { fx: 0.5, fy: 0.28, fr: 0.1, count: 2 },
            { fx: 0.5, fy: 0.72, fr: 0.1, count: 2 }
        ]
    },
    dustbowl: {
        id: 'dustbowl',
        name: 'Dustbowl',
        theme: 'desert',
        description: 'Small open desert. Fast expansions, faster rushes. Best for 2-4 players.',
        cols: 100,
        rows: 75,
        minPlayers: 1,
        maxPlayers: 4,
        features: [
            { kind: 'circle', fx: 0.5, fy: 0.5, fr: 0.06 },
            { kind: 'circle', fx: 0.3, fy: 0.72, fr: 0.035 },
            { kind: 'circle', fx: 0.7, fy: 0.28, fr: 0.035 }
        ],
        spawns: [
            { fx: 0.12, fy: 0.15 },
            { fx: 0.88, fy: 0.85 },
            { fx: 0.12, fy: 0.85 },
            { fx: 0.88, fy: 0.15 }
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
        description: 'Sprawling volcanic wasteland with a mine-rich outer ring. Up to 8 players.',
        cols: 200,
        rows: 150,
        minPlayers: 1,
        maxPlayers: 8,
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
            { fx: 0.28, fy: 0.9 },
            { fx: 0.5, fy: 0.08 },
            { fx: 0.5, fy: 0.92 }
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
    },
    rivergate: {
        id: 'rivergate',
        name: 'Rivergate',
        theme: 'wetland',
        description:
            'Six wedges and three rivers that bend near a dry hub. Cross bridges — or ford with engineers and scouts. 1-6 players.',
        cols: 160,
        rows: 120,
        minPlayers: 1,
        maxPlayers: 6,
        features: [
            // Light rocks in wedges (between rivers)
            { kind: 'circle', fx: 0.5 + 0.22, fy: 0.5, fr: 0.022 },
            { kind: 'circle', fx: 0.5 - 0.11, fy: 0.5 + 0.19, fr: 0.02 },
            { kind: 'circle', fx: 0.5 - 0.11, fy: 0.5 - 0.19, fr: 0.02 }
        ],
        water: {
            dryCenterFr: 0.12,
            riverHalfWidthFr: 0.022,
            bridgeRadiusFr: 0.28,
            bridgeHalfLenFr: 0.009,
            bridgeHalfWidthFr: 0.023,
            meanderAmpFr: 0.032,
            meanderCycles: 2.4,
            // Between hex spawns so each wedge is sealed to the edge
            spokeAnglesDeg: [30, 90, 150, 210, 270, 330]
        },
        spawns: hexSpawns(0.34),
        mineZones: [
            { fx: 0.5, fy: 0.5, fr: 0.1, count: 4 },
            ...hexSpawns(0.2).map(s => ({ fx: s.fx, fy: s.fy, fr: 0.06, count: 2 }))
        ]
    }
};

export const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];
export const DEFAULT_ARENA_ID: ArenaId = 'frostRift';
