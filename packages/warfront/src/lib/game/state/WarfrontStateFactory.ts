import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type {
    EconomyState,
    GameSettings,
    Player,
    ResearchState,
    UnitState,
    WarfrontState
} from '#lib/game/entities/gameTypes.js';
import { makeStructureState } from '#lib/game/actions/makeStructureState.js';
import { ARENAS, DEFAULT_ARENA_ID } from '#lib/game/maps/arenaDefs.js';
import { buildArena } from '#lib/game/maps/arenaFactory.js';
import { createInitialEconomy } from '#lib/game/simulation/economy/economy.js';
import { blockStructureCells } from '#lib/game/simulation/map/placement.js';
import { resolveManualSpawns } from '#lib/game/maps/spawnAssignments.js';
import { assignTeamSpawns, resolveMatchMode } from '#lib/game/teams/teams.js';

const STARTING_ENGINEERS = 3;

export function createInitialState(gameId: string, players: Player[], settings?: Partial<GameSettings>): WarfrontState {
    const cfg = WARFRONT_CONSTANTS.CONFIG;
    let arenaId = settings?.arenaId ?? DEFAULT_ARENA_ID;
    if (!ARENAS[arenaId] || ARENAS[arenaId].maxPlayers < players.length) {
        arenaId = 'cinderfields';
    }

    const gameplaySettings = {
        arenaId,
        fogOfWar: settings?.fogOfWar ?? true,
        gameSpeed: settings?.gameSpeed ?? cfg.GAME_SPEED.default,
        unitCap: settings?.unitCap ?? cfg.UNIT_CAP.default,
        scorchedEarthFade: settings?.scorchedEarthFade ?? cfg.SCORCHED_EARTH_FADE.default,
        matchMode: resolveMatchMode(settings?.matchMode)
    };

    const rngSeed = `wf-${gameId}`;
    const rng = new RandomNumberGenerator(rngSeed);
    const arena = buildArena(arenaId, players.length, rng);

    for (const player of players) {
        if (typeof player.teamId !== 'number') {
            player.teamId = player.slotIndex;
        }
    }

    const state: WarfrontState = {
        gameId,
        phase: 'countdown',
        gameplaySettings,
        countdownTicksRemaining: WARFRONT_CONSTANTS.COUNTDOWN_SECONDS * WARFRONT_CONSTANTS.TICK_RATE_HZ,
        arena,
        players,
        economies: {},
        research: {},
        units: {},
        structures: {},
        projectiles: [],
        tracers: [],
        explosions: [],
        tick: 0,
        nextEntityId: 1,
        rngSeed,
        rngState: null,
        actionSeq: 0
    };

    const manual = resolveManualSpawns(players, arena.spawns.length);
    const autoSpawns = manual ? null : assignTeamSpawns(players, arena.spawns);

    players.forEach((player, i) => {
        player.eliminated = false;
        player.finishPlace = undefined;
        player.unitsBuilt = 0;
        player.unitsLost = 0;
        player.unitsKilled = 0;
        player.structuresBuilt = 0;
        player.structuresLost = 0;
        player.structuresKilled = 0;

        state.economies[player.slotIndex] = createInitialEconomy() satisfies EconomyState;
        state.research[player.slotIndex] = { unlocked: [], progress: {}, active: [] } satisfies ResearchState;

        let spawn = arena.spawns[0]!;
        if (manual) {
            const pad = manual.get(player.slotIndex);
            if (pad !== undefined) spawn = arena.spawns[pad]!;
        } else {
            spawn = autoSpawns![i] ?? arena.spawns[0]!;
        }
        spawnHqWithEngineers(state, player.slotIndex, spawn.x, spawn.y);
        // Starting forces count as built so built/lost totals line up on the results screen.
        player.unitsBuilt = Object.values(state.units).filter(u => u.owner === player.slotIndex).length;
        player.structuresBuilt = Object.values(state.structures).filter(s => s.owner === player.slotIndex).length;
    });

    const rngSaved = rng.getState();
    state.rngState = rngSaved.state;
    return state;
}

function spawnHqWithEngineers(state: WarfrontState, owner: number, x: number, y: number): void {
    const hqDef = STRUCTURE_TYPES.hq;
    const hq = makeStructureState({
        id: `s_${state.nextEntityId++}`,
        owner,
        type: 'hq',
        x,
        y,
        hp: hqDef.maxHp,
        buildProgress: 1
    });
    hq.blockedCells = blockStructureCells(state, x, y, 'hq');
    state.structures[hq.id] = hq;

    const engineerDef = UNIT_TYPES.engineer;
    const toCenter = Math.atan2(state.arena.height / 2 - y, state.arena.width / 2 - x);
    for (let i = 0; i < STARTING_ENGINEERS; i++) {
        const angle = toCenter + (i - (STARTING_ENGINEERS - 1) / 2) * 0.6;
        const dist = hqDef.radius + engineerDef.radius + 14;
        const unit: UnitState = {
            id: `u_${state.nextEntityId++}`,
            owner,
            type: 'engineer',
            x: x + Math.cos(angle) * dist,
            y: y + Math.sin(angle) * dist,
            heading: angle,
            hp: engineerDef.maxHp,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        state.units[unit.id] = unit;
    }
}
