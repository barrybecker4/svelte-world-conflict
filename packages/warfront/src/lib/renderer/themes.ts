import type { ArenaTheme } from '$lib/game/maps/arenaDefs';

export interface ThemePalette {
    /** Ground base/detail colors blended by noise. */
    groundA: number;
    groundB: number;
    groundSpeckle: number;
    /** Impassable terrain fill and edge. */
    blockedA: number;
    blockedB: number;
    blockedEdge: number;
    /** Water / river fill. */
    waterA: number;
    waterB: number;
    /** Mine deposit crystal color. */
    mineColor: number;
    mineGlow: number;
    /** Background outside the arena. */
    void: number;
    gridLine: number;
}

export const THEMES: Record<ArenaTheme, ThemePalette> = {
    desert: {
        groundA: 0x8a6f47,
        groundB: 0xa8895c,
        groundSpeckle: 0x6e5535,
        blockedA: 0x5c4630,
        blockedB: 0x3e2f20,
        blockedEdge: 0x2c2115,
        waterA: 0x3a6e8a,
        waterB: 0x2a5570,
        mineColor: 0x35d0a0,
        mineGlow: 0x8ffce0,
        void: 0x14100a,
        gridLine: 0x00000018
    },
    frozen: {
        groundA: 0x9fb8c8,
        groundB: 0xc3d9e4,
        groundSpeckle: 0x7a97ab,
        blockedA: 0x37536b,
        blockedB: 0x1e3348,
        blockedEdge: 0x142433,
        waterA: 0x4a7a9a,
        waterB: 0x2e5a78,
        mineColor: 0x38b6ff,
        mineGlow: 0xa8e4ff,
        void: 0x0a1218,
        gridLine: 0x0c283a18
    },
    volcanic: {
        groundA: 0x4a4048,
        groundB: 0x635358,
        groundSpeckle: 0x352d33,
        blockedA: 0xd4491f,
        blockedB: 0x7a1f10,
        blockedEdge: 0x40120a,
        waterA: 0x2a3848,
        waterB: 0x1a2838,
        mineColor: 0xffb020,
        mineGlow: 0xffe08a,
        void: 0x120c0e,
        gridLine: 0x00000020
    },
    wetland: {
        groundA: 0x4a6b45,
        groundB: 0x62855a,
        groundSpeckle: 0x3a5535,
        blockedA: 0x4a4038,
        blockedB: 0x322a24,
        blockedEdge: 0x221c18,
        waterA: 0x2e6f9e,
        waterB: 0x1e5578,
        mineColor: 0x5ec8a0,
        mineGlow: 0xa8f0d0,
        void: 0x0c1410,
        gridLine: 0x00000018
    }
};
