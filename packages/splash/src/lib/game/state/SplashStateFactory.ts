import { isRenderMethod, SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPlayerColor, getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
import type {
    AiDifficulty,
    GameplaySettings,
    GameSettings,
    PendingGameConfiguration,
    Player,
    SeatRuntime,
    SplashState
} from '$lib/game/entities/gameTypes';
import { packOccupancyBase64, createEmptyOccupancy } from '$lib/mpm/occupancy';
import { inactivePaintIndicator } from '$lib/game/rendering/paintIndicators';

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

function clampFinite(
    raw: number | undefined,
    cfg: { min: number; max: number; default: number }
): number {
    const value =
        typeof raw === 'number' && Number.isFinite(raw) ? raw : cfg.default;
    return clamp(value, cfg.min, cfg.max);
}

export function resolveGameplaySettings(settings: GameSettings = {}): GameplaySettings {
    const cfg = SPLASH_CONSTANTS.CONFIG.MATCH_MINUTES;
    const matchMinutes = clamp(settings.matchMinutes ?? cfg.default, cfg.min, cfg.max);
    const renderMethod = isRenderMethod(settings.renderMethod)
        ? settings.renderMethod
        : SPLASH_CONSTANTS.CONFIG.RENDER_METHOD.default;
    return {
        matchMinutes,
        renderMethod,
        powerRegenPerSec: clampFinite(
            settings.powerRegenPerSec,
            SPLASH_CONSTANTS.CONFIG.POWER_REGEN_PER_SEC
        ),
        spawnSpeed: clampFinite(settings.spawnSpeed, SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED),
        viscosity: clampFinite(settings.viscosity, SPLASH_CONSTANTS.CONFIG.VISCOSITY),
        maxParticles: clampFinite(settings.maxParticles, SPLASH_CONSTANTS.CONFIG.MAX_PARTICLES),
        gridN: clampFinite(settings.gridN, SPLASH_CONSTANTS.CONFIG.GRID_N)
    };
}

function buildPlayersFromSlots(config: PendingGameConfiguration): Player[] {
    const activeSlots = config.playerSlots.filter(s => s.type === 'Set' || s.type === 'AI');
    return activeSlots.map((slot, idx) => {
        const isAI = slot.type === 'AI';
        const difficulty: AiDifficulty | undefined = isAI
            ? (slot.difficulty ?? 'easy')
            : slot.difficulty;
        return {
            slotIndex: slot.slotIndex,
            name:
                slot.name ??
                (isAI ? `CPU ${idx + 1}` : getPlayerDefaultName(slot.slotIndex)),
            color: getPlayerColor(slot.slotIndex),
            isAI,
            difficulty,
            stealVolume: 0,
            ownDrained: 0
        };
    });
}

function buildSeats(players: Player[]): SeatRuntime[] {
    return players.map(p => ({
        slotIndex: p.slotIndex,
        power: SPLASH_CONSTANTS.POWER_MAX,
        paintMode: 'build' as const,
        paintIndicator: inactivePaintIndicator('build')
    }));
}

function emptyFluid(n: number) {
    return {
        soupB64: '',
        occupancyB64: packOccupancyBase64(createEmptyOccupancy(n)),
        particleCount: 0
    };
}

/** Build countdown SplashState from lobby configuration. */
function createSplashState(
    gameId: string,
    config: PendingGameConfiguration,
    opts?: { now?: number; seed?: number }
): SplashState {
    const now = opts?.now ?? Date.now();
    const seed = opts?.seed ?? (Math.floor(Math.random() * 1e9) | 1);
    const settings = resolveGameplaySettings(config.settings);
    const players = buildPlayersFromSlots(config);

    return {
        gameId,
        actionSeq: 0,
        phase: 'countdown',
        tick: 0,
        players,
        seats: buildSeats(players),
        settings,
        matchStartedAt: null,
        matchEndsAt: null,
        countdownEndsAt: now + SPLASH_CONSTANTS.COUNTDOWN_SECONDS * 1000,
        winnerSlotIndices: [],
        fluid: emptyFluid(settings.gridN),
        sfxEvents: [],
        rngSeed: seed,
        rngState: seed
    };
}

/** Build PendingGameConfiguration from concrete players, then create countdown state. */
export function createInitialState(
    gameId: string,
    players: Player[],
    settings: GameSettings = {}
): SplashState {
    const playerSlots = players.map(p => ({
        slotIndex: p.slotIndex,
        type: (p.isAI ? 'AI' : 'Set') as 'AI' | 'Set',
        name: p.name,
        difficulty: p.isAI ? (p.difficulty ?? 'easy') : p.difficulty
    }));
    const state = createSplashState(gameId, { playerSlots, settings });
    state.players = players.map(p => ({
        ...p,
        color: p.color || getPlayerColor(p.slotIndex),
        difficulty: p.isAI ? (p.difficulty ?? 'easy') : p.difficulty,
        stealVolume: p.stealVolume ?? 0,
        ownDrained: p.ownDrained ?? 0
    }));
    state.seats = buildSeats(state.players);
    return state;
}
