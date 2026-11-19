import type { ArenaTheme } from '#lib/game/maps/arenaDefs.js';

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
    /** Highlight streaks for flowing water. */
    waterHighlight: number;
    /** Bridge deck plank colors. */
    bridgeA: number;
    bridgeB: number;
    bridgeRail: number;
    /** Mine deposit crystal color. */
    mineColor: number;
    mineGlow: number;
    /** Background outside the arena. */
    void: number;
    gridLine: number;
}

export const THEMES: Record<ArenaTheme, ThemePalette> = {
    desert: {
        groundA: 0xb8956a,
        groundB: 0xd4b48a,
        groundSpeckle: 0x9a7850,
        blockedA: 0x6e5640,
        blockedB: 0x4a3a2a,
        blockedEdge: 0x2c2115,
        waterA: 0x4a7e9a,
        waterB: 0x3a6580,
        waterHighlight: 0x7ab8d0,
        bridgeA: 0x7a5f40,
        bridgeB: 0x9a7850,
        bridgeRail: 0x3e2e1f,
        mineColor: 0x35d0a0,
        mineGlow: 0x8ffce0,
        void: 0x14100a,
        gridLine: 0x00000018
    },
    /** Bleached mineral crust — cooler and whiter than desert, less blue than frozen. */
    salt: {
        groundA: 0xd0d4d6,
        groundB: 0xe6eaec,
        groundSpeckle: 0xa6aeb2,
        blockedA: 0x5a6268,
        blockedB: 0x3a4248,
        blockedEdge: 0x1a2228,
        waterA: 0x4ea0a8,
        waterB: 0x348088,
        waterHighlight: 0x8ed0d8,
        bridgeA: 0x8a9094,
        bridgeB: 0xa8b0b4,
        bridgeRail: 0x2a3034,
        mineColor: 0x2cbc9c,
        mineGlow: 0x9aecd8,
        void: 0x0e1216,
        gridLine: 0x1a283018
    },
    frozen: {
        groundA: 0xb8ced8,
        groundB: 0xd8e8f0,
        groundSpeckle: 0x8aa8b8,
        blockedA: 0x486878,
        blockedB: 0x2a4458,
        blockedEdge: 0x142433,
        waterA: 0x5a8aaa,
        waterB: 0x3e6a88,
        waterHighlight: 0x9ecce8,
        bridgeA: 0x6a7a88,
        bridgeB: 0x8a9aa8,
        bridgeRail: 0x2a3848,
        mineColor: 0x38b6ff,
        mineGlow: 0xa8e4ff,
        void: 0x0a1218,
        gridLine: 0x0c283a18
    },
    volcanic: {
        groundA: 0x6a6068,
        groundB: 0x8a7a80,
        groundSpeckle: 0x504850,
        blockedA: 0xd4491f,
        blockedB: 0x8a2f18,
        blockedEdge: 0x40120a,
        waterA: 0x3a4858,
        waterB: 0x2a3848,
        waterHighlight: 0x5a7080,
        bridgeA: 0x5a4840,
        bridgeB: 0x7a6050,
        bridgeRail: 0x2a1810,
        mineColor: 0xffb020,
        mineGlow: 0xffe08a,
        void: 0x120c0e,
        gridLine: 0x00000020
    },
    wetland: {
        groundA: 0x6a8b60,
        groundB: 0x8aaa78,
        groundSpeckle: 0x557048,
        blockedA: 0x5a5048,
        blockedB: 0x423830,
        blockedEdge: 0x221c18,
        waterA: 0x3e7fae,
        waterB: 0x2e6588,
        waterHighlight: 0x7ec8e8,
        bridgeA: 0x8a6a48,
        bridgeB: 0xaa8558,
        bridgeRail: 0x3a2818,
        mineColor: 0x5ec8a0,
        mineGlow: 0xa8f0d0,
        void: 0x0c1410,
        gridLine: 0x00000018
    }
};
