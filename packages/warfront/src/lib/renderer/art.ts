import { Container, Graphics } from 'pixi.js';
import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';

/**
 * All art is procedural vector drawing (original, no external assets).
 * Detailed art is drawn at 4x scale and rendered to a texture once per
 * (type, team color); sprites scale it back down so zooming in stays crisp.
 */
export const ART_SCALE = 4;

function darken(color: number, factor: number): number {
    const r = Math.round(((color >> 16) & 0xff) * factor);
    const g = Math.round(((color >> 8) & 0xff) * factor);
    const b = Math.round((color & 0xff) * factor);
    return (r << 16) | (g << 8) | b;
}

const HULL = 0x3d4148;
const HULL_DARK = 0x2a2d33;
const HULL_LIGHT = 0x565b64;
const BARREL = 0x1e2126;
const PANEL_LINE = 0x22252a;

/** Body facing +x. Sized in world units * ART_SCALE. */
export function drawUnit(type: UnitTypeId, teamColor: number): Graphics {
    const g = new Graphics();
    const s = ART_SCALE;
    const team = teamColor;
    const teamDark = darken(teamColor, 0.6);

    switch (type) {
        case 'engineer': {
            // Compact dozer with a toolage arm.
            g.roundRect(-8 * s, -6 * s, 16 * s, 12 * s, 2 * s).fill(HULL);
            g.roundRect(-8 * s, -6 * s, 16 * s, 3 * s, 1.5 * s).fill(HULL_LIGHT);
            g.roundRect(-6 * s, -4 * s, 9 * s, 8 * s, 1.5 * s).fill(team);
            g.rect(-6 * s, -0.6 * s, 9 * s, 1.2 * s).fill(PANEL_LINE);
            // Tracks
            g.roundRect(-9 * s, -8 * s, 18 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            g.roundRect(-9 * s, 5.4 * s, 18 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            // Crane arm
            g.rect(3 * s, -1.2 * s, 8 * s, 2.4 * s).fill(HULL_LIGHT);
            g.circle(11 * s, 0, 2.4 * s).fill(teamDark).stroke({ width: s * 0.6, color: PANEL_LINE });
            break;
        }
        case 'scout': {
            // Fast wedge buggy.
            g.poly([10 * s, 0, -7 * s, -6 * s, -4 * s, 0, -7 * s, 6 * s]).fill(HULL);
            g.poly([8 * s, 0, -5 * s, -4 * s, -3 * s, 0, -5 * s, 4 * s]).fill(team);
            g.circle(-5 * s, -6 * s, 2 * s).fill(HULL_DARK);
            g.circle(-5 * s, 6 * s, 2 * s).fill(HULL_DARK);
            g.circle(4 * s, 0, 1.4 * s).fill(0xcfe8ff);
            break;
        }
        case 'tank': {
            g.roundRect(-10 * s, -7 * s, 20 * s, 14 * s, 2.5 * s).fill(HULL);
            // Tracks
            g.roundRect(-11 * s, -9 * s, 22 * s, 3 * s, 1.4 * s).fill(HULL_DARK);
            g.roundRect(-11 * s, 6 * s, 22 * s, 3 * s, 1.4 * s).fill(HULL_DARK);
            for (let i = 0; i < 6; i++) {
                g.rect((-10 + i * 3.6) * s, -9 * s, 1 * s, 3 * s).fill(PANEL_LINE);
                g.rect((-10 + i * 3.6) * s, 6 * s, 1 * s, 3 * s).fill(PANEL_LINE);
            }
            // Hull plates
            g.rect(-10 * s, -2 * s, 20 * s, 0.8 * s).fill(PANEL_LINE);
            // Turret
            g.circle(-1 * s, 0, 5.5 * s).fill(team).stroke({ width: s, color: teamDark });
            g.rect(-1 * s, -1.2 * s, 13 * s, 2.4 * s).fill(BARREL);
            g.rect(10.4 * s, -1.6 * s, 1.8 * s, 3.2 * s).fill(HULL_LIGHT);
            break;
        }
        case 'heavyTank': {
            g.roundRect(-13 * s, -9 * s, 26 * s, 18 * s, 3 * s).fill(HULL);
            g.roundRect(-14 * s, -11.5 * s, 28 * s, 3.6 * s, 1.6 * s).fill(HULL_DARK);
            g.roundRect(-14 * s, 7.9 * s, 28 * s, 3.6 * s, 1.6 * s).fill(HULL_DARK);
            g.rect(-13 * s, -3 * s, 26 * s, 1 * s).fill(PANEL_LINE);
            g.rect(-13 * s, 2 * s, 26 * s, 1 * s).fill(PANEL_LINE);
            // Twin-barrel turret
            g.circle(-2 * s, 0, 7.5 * s).fill(team).stroke({ width: 1.2 * s, color: teamDark });
            g.rect(-2 * s, -3.4 * s, 16 * s, 2.4 * s).fill(BARREL);
            g.rect(-2 * s, 1 * s, 16 * s, 2.4 * s).fill(BARREL);
            g.circle(-2 * s, 0, 2.4 * s).fill(HULL_LIGHT);
            break;
        }
        case 'mobileArtillery': {
            g.roundRect(-10 * s, -7 * s, 20 * s, 14 * s, 2 * s).fill(HULL);
            g.roundRect(-11 * s, -9 * s, 22 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            g.roundRect(-11 * s, 6.4 * s, 22 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            // Recoil bed + long tube raised at an angle (drawn foreshortened).
            g.roundRect(-8 * s, -3.5 * s, 8 * s, 7 * s, 1.4 * s).fill(teamDark);
            g.rect(-4 * s, -1.6 * s, 16 * s, 3.2 * s).fill(BARREL);
            g.rect(11 * s, -2.2 * s, 2.4 * s, 4.4 * s).fill(HULL_LIGHT);
            g.rect(-4 * s, -1.6 * s, 3 * s, 3.2 * s).fill(team);
            break;
        }
        case 'rocketTruck': {
            g.roundRect(-11 * s, -7 * s, 22 * s, 14 * s, 2 * s).fill(HULL);
            g.roundRect(-12 * s, -9 * s, 24 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            g.roundRect(-12 * s, 6.4 * s, 24 * s, 2.6 * s, 1.2 * s).fill(HULL_DARK);
            // Cab
            g.roundRect(6 * s, -5 * s, 5.5 * s, 10 * s, 1.4 * s).fill(team);
            // Rocket rack: 2x3 tubes
            g.roundRect(-9 * s, -5.5 * s, 13 * s, 11 * s, 1.4 * s).fill(teamDark);
            for (let row = 0; row < 2; row++) {
                for (let col = 0; col < 3; col++) {
                    g.circle((-6.5 + col * 4) * s, (-2.6 + row * 5.2) * s, 1.7 * s)
                        .fill(BARREL)
                        .stroke({ width: 0.5 * s, color: HULL_LIGHT });
                }
            }
            break;
        }
        case 'plasmaEngine': {
            // Low siege chassis with glowing core and focusing rail (no classic turret).
            g.roundRect(-16 * s, -9 * s, 32 * s, 18 * s, 3 * s).fill(HULL);
            g.roundRect(-17 * s, -11 * s, 34 * s, 3 * s, 1.2 * s).fill(HULL_DARK);
            g.roundRect(-17 * s, 8 * s, 34 * s, 3 * s, 1.2 * s).fill(HULL_DARK);
            // Track cleats
            for (let i = 0; i < 7; i++) {
                g.rect((-15 + i * 4.8) * s, -11 * s, 1.2 * s, 3 * s).fill(PANEL_LINE);
                g.rect((-15 + i * 4.8) * s, 8 * s, 1.2 * s, 3 * s).fill(PANEL_LINE);
            }
            // Hull plating seams + rivets
            g.rect(-14 * s, -2.4 * s, 10 * s, 0.7 * s).fill(PANEL_LINE);
            g.rect(-14 * s, 1.7 * s, 10 * s, 0.7 * s).fill(PANEL_LINE);
            for (let i = 0; i < 4; i++) {
                g.circle((-12 + i * 3.2) * s, -7 * s, 0.7 * s).fill(HULL_LIGHT);
                g.circle((-12 + i * 3.2) * s, 7 * s, 0.7 * s).fill(HULL_LIGHT);
            }
            // Coolant / energy veins (layered for depth)
            g.rect(-12 * s, -5.4 * s, 20 * s, 2 * s).fill({ color: 0x134e4a, alpha: 0.9 });
            g.rect(-12 * s, -5 * s, 20 * s, 1.2 * s).fill(0x5eead4);
            g.rect(-12 * s, 3.4 * s, 20 * s, 2 * s).fill({ color: 0x134e4a, alpha: 0.9 });
            g.rect(-12 * s, 3.8 * s, 20 * s, 1.2 * s).fill(0x5eead4);
            g.rect(-10 * s, -4.2 * s, 1 * s, 8.4 * s).fill(0x2dd4bf);
            g.rect(2 * s, -4.2 * s, 1 * s, 8.4 * s).fill(0x2dd4bf);
            // Core housing
            g.circle(-2 * s, 0, 6.8 * s).fill(0x1a2330);
            g.circle(-2 * s, 0, 6 * s).fill(teamDark).stroke({ width: s, color: team });
            g.circle(-2 * s, 0, 3.2 * s).fill(0xa5f3fc);
            g.circle(-2 * s, 0, 1.4 * s).fill(0xffffff);
            // Focusing rail with emitter notches
            g.roundRect(2 * s, -2.2 * s, 20 * s, 4.4 * s, 1.2 * s).fill(HULL_LIGHT);
            g.rect(4 * s, -1 * s, 16 * s, 2 * s).fill(0x22d3ee);
            for (let i = 0; i < 4; i++) {
                g.rect((6 + i * 3.5) * s, -1.6 * s, 1.2 * s, 3.2 * s).fill(0x67e8f9);
            }
            g.rect(20 * s, -2.8 * s, 2.4 * s, 5.6 * s).fill(0xe0f2fe);
            break;
        }
        case 'infernalHowitzer': {
            // Brutalist slab with exhaust stacks and open furnace muzzle.
            g.roundRect(-17 * s, -11 * s, 34 * s, 22 * s, 2 * s).fill(0x2a2220);
            g.roundRect(-18 * s, -13.5 * s, 36 * s, 3.5 * s, 1 * s).fill(0x1a1614);
            g.roundRect(-18 * s, 10 * s, 36 * s, 3.5 * s, 1 * s).fill(0x1a1614);
            // Heat-stained plating
            g.rect(-15 * s, -8 * s, 12 * s, 1 * s).fill(0x3a2a22);
            g.rect(-15 * s, 7 * s, 12 * s, 1 * s).fill(0x3a2a22);
            for (let i = 0; i < 6; i++) {
                g.rect((-16 + i * 5.2) * s, -13.5 * s, 1.4 * s, 3.5 * s).fill(0x0f0d0c);
                g.rect((-16 + i * 5.2) * s, 10 * s, 1.4 * s, 3.5 * s).fill(0x0f0d0c);
            }
            // Exhaust stacks with rim collars
            g.rect(-10 * s, -14 * s, 4 * s, 6 * s).fill(HULL_DARK);
            g.rect(-4 * s, -15 * s, 4 * s, 7 * s).fill(HULL_DARK);
            g.rect(-10.4 * s, -14.8 * s, 4.8 * s, 1.4 * s).fill(0x1e2126);
            g.rect(-4.4 * s, -15.8 * s, 4.8 * s, 1.4 * s).fill(0x1e2126);
            g.circle(-8 * s, -14.5 * s, 2 * s).fill(0xff6a2a);
            g.circle(-8 * s, -14.5 * s, 0.9 * s).fill(0xfff1a8);
            g.circle(-2 * s, -15.5 * s, 2.2 * s).fill(0xff8c3b);
            g.circle(-2 * s, -15.5 * s, 1 * s).fill(0xfff1a8);
            // Ember vents with dark surrounds
            for (let i = 0; i < 4; i++) {
                g.rect((-12.4 + i * 5) * s, 3.6 * s, 3.2 * s, 2.8 * s).fill(0x1a1010);
                g.rect((-12 + i * 5) * s, 4 * s, 2.4 * s, 2 * s).fill(0xff6a2a);
            }
            // Furnace housing + open muzzle
            g.roundRect(-2 * s, -7 * s, 14 * s, 14 * s, 1.4 * s).fill(teamDark);
            g.rect(-1 * s, -5.5 * s, 8 * s, 0.8 * s).fill(0x1a1010);
            g.rect(-1 * s, 4.7 * s, 8 * s, 0.8 * s).fill(0x1a1010);
            g.circle(10 * s, 0, 7 * s).fill(0x1a1010).stroke({ width: 1.2 * s, color: 0xff8c3b });
            g.circle(10 * s, 0, 5.4 * s).stroke({ width: 0.7 * s, color: 0x5c2a14 });
            g.circle(10 * s, 0, 4.2 * s).fill(0xff6a2a);
            g.circle(10 * s, 0, 2 * s).fill(0xfff1a8);
            break;
        }
        case 'stormColossus': {
            // Tall angular body with twin coil pylons — never a big tank.
            g.poly([
                -14 * s, -8 * s,
                12 * s, -10 * s,
                16 * s, 0,
                12 * s, 10 * s,
                -14 * s, 8 * s,
                -18 * s, 0
            ]).fill(HULL);
            // Armor facets
            g.poly([
                -12 * s, -5 * s,
                8 * s, -6.5 * s,
                10 * s, 0,
                8 * s, 6.5 * s,
                -12 * s, 5 * s,
                -14.5 * s, 0
            ]).fill(HULL_LIGHT);
            g.poly([
                -10 * s, -3 * s,
                4 * s, -4 * s,
                5.5 * s, 0,
                4 * s, 4 * s,
                -10 * s, 3 * s,
                -12 * s, 0
            ]).fill(HULL);
            g.roundRect(-16 * s, -12 * s, 30 * s, 3.2 * s, 1 * s).fill(HULL_DARK);
            g.roundRect(-16 * s, 8.8 * s, 30 * s, 3.2 * s, 1 * s).fill(HULL_DARK);
            for (let i = 0; i < 5; i++) {
                g.rect((-14 + i * 5.5) * s, -12 * s, 1.2 * s, 3.2 * s).fill(PANEL_LINE);
                g.rect((-14 + i * 5.5) * s, 8.8 * s, 1.2 * s, 3.2 * s).fill(PANEL_LINE);
            }
            // Twin coil pylons with wrap rings
            g.rect(-6 * s, -16 * s, 3.2 * s, 12 * s).fill(teamDark);
            g.rect(2 * s, -16 * s, 3.2 * s, 12 * s).fill(teamDark);
            for (let i = 0; i < 3; i++) {
                g.rect(-6.4 * s, (-14 + i * 3.2) * s, 4 * s, 1 * s).fill(0xc4b5fd);
                g.rect(1.6 * s, (-14 + i * 3.2) * s, 4 * s, 1 * s).fill(0xc4b5fd);
            }
            g.circle(-4.4 * s, -17 * s, 3.4 * s).fill(0xa78bfa).stroke({ width: s, color: team });
            g.circle(-4.4 * s, -17 * s, 1.4 * s).fill(0xe9d5ff);
            g.circle(3.6 * s, -17 * s, 3.4 * s).fill(0xa78bfa).stroke({ width: s, color: team });
            g.circle(3.6 * s, -17 * s, 1.4 * s).fill(0xe9d5ff);
            // Crackling crown
            g.poly([
                -8 * s, -18 * s,
                0, -22 * s,
                8 * s, -18 * s,
                4 * s, -16 * s,
                -4 * s, -16 * s
            ]).fill(0xe9d5ff);
            g.circle(0, -2 * s, 4 * s).fill(team).stroke({ width: s, color: 0xc4b5fd });
            g.circle(0, -2 * s, 1.6 * s).fill(0xffffff);
            break;
        }
    }
    return g;
}

const MASS_GLOW = 0x35d0a0;
const ENERGY_CORE = 0xfff1a8;
const ENERGY_CORE_HOT = 0xffffff;

/** Structures are drawn facing +x when they have an aiming turret; others face up. */
export function drawStructure(type: StructureTypeId, teamColor: number, economyUpgraded = false): Graphics {
    const g = new Graphics();
    const s = ART_SCALE;
    const r = STRUCTURE_TYPES[type].radius;
    const team = teamColor;
    const teamDark = darken(teamColor, 0.6);

    switch (type) {
        case 'hq': {
            // Fortified command nexus: layered octagon with a glowing core.
            g.regularPoly(0, 0, r * s, 8, Math.PI / 8).fill(HULL_DARK);
            g.regularPoly(0, 0, r * 0.86 * s, 8, Math.PI / 8).fill(HULL);
            g.regularPoly(0, 0, r * 0.62 * s, 8, Math.PI / 8).fill(teamDark).stroke({ width: s, color: PANEL_LINE });
            g.regularPoly(0, 0, r * 0.4 * s, 4, Math.PI / 4).fill(team);
            g.circle(0, 0, r * 0.18 * s).fill(0xffffff);
            // Corner bastions
            for (let i = 0; i < 4; i++) {
                const angle = (Math.PI / 2) * i + Math.PI / 4;
                const bx = Math.cos(angle) * r * 0.86 * s;
                const by = Math.sin(angle) * r * 0.86 * s;
                g.circle(bx, by, r * 0.16 * s).fill(HULL_LIGHT).stroke({ width: 0.8 * s, color: PANEL_LINE });
            }
            break;
        }
        case 'factory': {
            g.roundRect(-r * s, -r * 0.85 * s, 2 * r * s, 1.7 * r * s, 3 * s).fill(HULL);
            // Sawtooth roof
            for (let i = 0; i < 3; i++) {
                g.rect((-r + (i * 2 * r) / 3) * s, -r * 0.85 * s, (2 * r) / 3 * 0.55 * s, 1.7 * r * s).fill(HULL_LIGHT);
            }
            // Assembly bay door (front)
            g.roundRect(-r * 0.55 * s, r * 0.25 * s, r * 1.1 * s, r * 0.55 * s, 1.5 * s).fill(teamDark);
            g.rect(-r * 0.55 * s, r * 0.5 * s, r * 1.1 * s, 0.8 * s).fill(PANEL_LINE);
            g.roundRect(-r * s, -r * 0.85 * s, 2 * r * s, r * 0.28 * s, 2 * s).fill(team);
            break;
        }
        case 'powerPlant': {
            if (economyUpgraded) {
                g.circle(0, 0, r * 1.12 * s).fill({ color: ENERGY_CORE, alpha: 0.22 });
            }
            g.circle(0, 0, r * s).fill(HULL);
            g.circle(0, 0, r * 0.8 * s).fill(HULL_DARK);
            // Reactor ring segments (denser when Efficient Power is unlocked)
            const segments = economyUpgraded ? 8 : 6;
            const ringWidth = economyUpgraded ? 3.2 * s : 2.4 * s;
            for (let i = 0; i < segments; i++) {
                const a0 = (i / segments) * Math.PI * 2;
                const span = (Math.PI * 2) / segments / (economyUpgraded ? 1.35 : 2);
                g.moveTo(Math.cos(a0) * r * 0.78 * s, Math.sin(a0) * r * 0.78 * s)
                    .arc(0, 0, r * 0.78 * s, a0, a0 + span)
                    .stroke({ width: ringWidth, color: team });
            }
            const coreColor = economyUpgraded ? ENERGY_CORE_HOT : ENERGY_CORE;
            const coreR = economyUpgraded ? r * 0.42 : r * 0.34;
            g.circle(0, 0, coreR * s).fill(coreColor).stroke({ width: s, color: teamDark });
            if (economyUpgraded) {
                g.circle(0, 0, r * 0.18 * s).fill(ENERGY_CORE);
            }
            break;
        }
        case 'extractor': {
            if (economyUpgraded) {
                g.regularPoly(0, 0, r * 1.18 * s, 6, 0).stroke({ width: 1.6 * s, color: MASS_GLOW, alpha: 0.85 });
            }
            g.regularPoly(0, 0, r * s, 6, 0).fill(HULL);
            g.regularPoly(0, 0, r * 0.72 * s, 6, 0).fill(teamDark);
            // Drill head
            g.circle(0, 0, r * 0.4 * s).fill(HULL_LIGHT).stroke({ width: s, color: PANEL_LINE });
            g.circle(0, 0, (economyUpgraded ? r * 0.26 : r * 0.18) * s).fill(economyUpgraded ? MASS_GLOW : team);
            if (economyUpgraded) {
                // Crystal feeder pipes at hex vertices
                for (let i = 0; i < 6; i++) {
                    const angle = (Math.PI / 3) * i;
                    const ix = Math.cos(angle) * r * 0.55 * s;
                    const iy = Math.sin(angle) * r * 0.55 * s;
                    const ox = Math.cos(angle) * r * 0.92 * s;
                    const oy = Math.sin(angle) * r * 0.92 * s;
                    g.moveTo(ix, iy).lineTo(ox, oy).stroke({ width: 1.4 * s, color: MASS_GLOW });
                    g.circle(ox, oy, 1.6 * s).fill(MASS_GLOW);
                }
            }
            break;
        }
        case 'tower': {
            g.regularPoly(0, 0, r * s, 4, Math.PI / 4).fill(HULL_DARK);
            g.regularPoly(0, 0, r * 0.7 * s, 4, Math.PI / 4).fill(HULL);
            g.circle(0, 0, r * 0.46 * s).fill(team).stroke({ width: s, color: teamDark });
            g.rect(0, -1.2 * s, r * 1.05 * s, 2.4 * s).fill(BARREL);
            break;
        }
        case 'heavyTower': {
            g.regularPoly(0, 0, r * s, 4, Math.PI / 4).fill(HULL_DARK);
            g.regularPoly(0, 0, r * 0.78 * s, 4, Math.PI / 4).fill(HULL);
            g.circle(0, 0, r * 0.52 * s).fill(team).stroke({ width: 1.2 * s, color: teamDark });
            g.rect(0, -3 * s, r * 1.15 * s, 2.2 * s).fill(BARREL);
            g.rect(0, 0.8 * s, r * 1.15 * s, 2.2 * s).fill(BARREL);
            break;
        }
        case 'artillery': {
            g.circle(0, 0, r * s).fill(HULL_DARK);
            g.circle(0, 0, r * 0.74 * s).fill(HULL);
            g.roundRect(0, -r * 0.3 * s, r * 1.5 * s, r * 0.6 * s, 2 * s).fill(BARREL);
            g.rect(r * 1.28 * s, -r * 0.4 * s, r * 0.22 * s, r * 0.8 * s).fill(HULL_LIGHT);
            g.circle(0, 0, r * 0.32 * s).fill(team).stroke({ width: s, color: teamDark });
            break;
        }
        case 'heavyArtillery': {
            g.circle(0, 0, r * s).fill(HULL_DARK);
            g.regularPoly(0, 0, r * 0.85 * s, 8, 0).fill(HULL);
            g.roundRect(0, -r * 0.24 * s, r * 1.7 * s, r * 0.48 * s, 2 * s).fill(BARREL);
            g.roundRect(-r * 0.5 * s, -r * 0.4 * s, r * s, r * 0.8 * s, 2 * s).fill(teamDark);
            g.circle(0, 0, r * 0.3 * s).fill(team);
            g.rect(r * 1.5 * s, -r * 0.5 * s, r * 0.2 * s, r * s).fill(HULL_LIGHT);
            break;
        }
        case 'researchPlant': {
            g.roundRect(-r * s, -r * 0.8 * s, 2 * r * s, 1.6 * r * s, 4 * s).fill(HULL);
            // Dome
            g.circle(0, -r * 0.1 * s, r * 0.55 * s).fill(teamDark).stroke({ width: s, color: PANEL_LINE });
            g.circle(0, -r * 0.1 * s, r * 0.3 * s).fill(0xbfe3ff);
            // Antenna
            g.rect(r * 0.5 * s, -r * 0.9 * s, 1.2 * s, r * 0.6 * s).fill(HULL_LIGHT);
            g.circle(r * 0.52 * s, -r * 0.95 * s, 1.8 * s).fill(team);
            break;
        }
        case 'shieldGenerator': {
            g.circle(0, 0, r * s).fill(HULL_DARK);
            g.circle(0, 0, r * 0.82 * s).fill(HULL);
            g.circle(0, 0, r * 0.55 * s).stroke({ width: 2 * s, color: 0x5eead4 });
            g.circle(0, 0, r * 0.35 * s).fill(teamDark);
            g.circle(0, 0, r * 0.18 * s).fill(0x99f6e4);
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i;
                g.circle(Math.cos(a) * r * 0.7 * s, Math.sin(a) * r * 0.7 * s, r * 0.1 * s).fill(0x5eead4);
            }
            break;
        }
    }
    return g;
}

/** Flat strategic icon shown when zoomed far out; drawn at icon-space size ~12px. */
export function drawUnitIcon(type: UnitTypeId, teamColor: number): Graphics {
    const g = new Graphics();
    const s = ART_SCALE;
    switch (type) {
        case 'engineer':
            g.circle(0, 0, 5 * s).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            g.rect(-2.4 * s, -0.8 * s, 4.8 * s, 1.6 * s).fill(0x000000);
            g.rect(-0.8 * s, -2.4 * s, 1.6 * s, 4.8 * s).fill(0x000000);
            break;
        case 'scout':
            g.poly([0, -5 * s, 4.4 * s, 3.6 * s, -4.4 * s, 3.6 * s]).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            break;
        case 'tank':
        case 'heavyTank':
            g.rect(-4.5 * s, -4.5 * s, 9 * s, 9 * s).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            if (type === 'heavyTank') g.rect(-2 * s, -2 * s, 4 * s, 4 * s).fill(0x000000);
            break;
        case 'plasmaEngine':
            g.rect(-5 * s, -3.5 * s, 10 * s, 7 * s).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            g.rect(1 * s, -1.2 * s, 5 * s, 2.4 * s).fill(0xa5f3fc);
            break;
        case 'infernalHowitzer':
            g.rect(-5 * s, -4.5 * s, 10 * s, 9 * s).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            g.circle(2 * s, 0, 2.4 * s).fill(0xff6a2a);
            break;
        case 'stormColossus':
            g.poly([0, -6 * s, 5.5 * s, 4.5 * s, -5.5 * s, 4.5 * s])
                .fill(teamColor)
                .stroke({ width: 1.2 * s, color: 0x000000 });
            g.circle(0, -1 * s, 1.8 * s).fill(0xa78bfa);
            break;
        case 'mobileArtillery':
        case 'rocketTruck':
            g.poly([0, -5.5 * s, 5 * s, 4 * s, -5 * s, 4 * s]).fill(teamColor).stroke({ width: 1.2 * s, color: 0x000000 });
            g.circle(0, 0.8 * s, 1.6 * s).fill(0x000000);
            break;
    }
    return g;
}

export function drawStructureIcon(type: StructureTypeId, teamColor: number, economyUpgraded = false): Graphics {
    const g = new Graphics();
    const s = ART_SCALE;
    const size = type === 'hq' ? 10 : 7;
    if (type === 'hq') {
        g.regularPoly(0, 0, size * s, 5, 0).fill(teamColor).stroke({ width: 1.6 * s, color: 0x000000 });
        g.regularPoly(0, 0, size * 0.45 * s, 5, 0).fill(0x000000);
    } else {
        g.rect(-size * s, -size * s, 2 * size * s, 2 * size * s)
            .fill(teamColor)
            .stroke({ width: 1.4 * s, color: 0x000000 });
        if (type === 'factory') g.rect(-size * 0.5 * s, -size * 0.5 * s, size * s, size * s).fill(0x000000);
        if (type === 'extractor') {
            g.circle(0, 0, size * 0.45 * s).fill(economyUpgraded ? MASS_GLOW : 0x000000);
            if (economyUpgraded) {
                g.circle(0, 0, size * 0.7 * s).stroke({ width: 1.2 * s, color: MASS_GLOW });
            }
        }
        if (type === 'powerPlant' && economyUpgraded) {
            g.circle(0, 0, size * 0.4 * s).fill(ENERGY_CORE_HOT);
            g.circle(0, 0, size * 0.75 * s).stroke({ width: 1.2 * s, color: ENERGY_CORE });
        }
        if (type === 'tower' || type === 'heavyTower') {
            g.poly([0, -size * 0.7 * s, size * 0.6 * s, size * 0.5 * s, -size * 0.6 * s, size * 0.5 * s]).fill(0x000000);
        }
        if (type === 'artillery' || type === 'heavyArtillery') {
            g.rect(-size * 0.2 * s, -size * 0.85 * s, size * 0.4 * s, size * 1.1 * s).fill(0x000000);
        }
        if (type === 'shieldGenerator') {
            g.circle(0, 0, size * 0.75 * s).stroke({ width: 1.4 * s, color: 0x5eead4 });
            g.circle(0, 0, size * 0.35 * s).fill(0x99f6e4);
        }
    }
    return g;
}

/** Crystalline mass deposit marker. */
export function drawMine(color: number, glow: number): Container {
    const c = new Container();
    const g = new Graphics();
    const s = ART_SCALE;
    g.regularPoly(0, 0, 13 * s, 6, Math.PI / 6).fill({ color, alpha: 0.18 });
    g.poly([0, -9 * s, 6 * s, -2 * s, 3.4 * s, 7 * s, -3.4 * s, 7 * s, -6 * s, -2 * s]).fill(color).stroke({
        width: s,
        color: glow
    });
    g.poly([0, -9 * s, 2 * s, -2.4 * s, 0, 7 * s]).fill({ color: glow, alpha: 0.55 });
    c.addChild(g);
    return c;
}
