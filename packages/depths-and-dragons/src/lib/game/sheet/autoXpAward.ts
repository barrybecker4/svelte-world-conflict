import type { BookkeepingDiff } from '../bookkeeping/bookkeeping';
import { getActiveLevelState, isBlueprintMode } from '../level/levelState';
import { slotsWitnessingThread } from '../map/explorationMap';
import type {
    BlueprintEntity,
    EntityRuntimeState,
    GameRecord,
    Scenario
} from '../types';
import { levelUpSheetFromXp, type LevelUpChange } from './levelAdvancement';
import { encounterXp } from './monsterXp';
import { xpToReachLevel } from './xpProgress';

export interface AwardSnapshot {
    entityStates: Record<string, EntityRuntimeState>;
    primaryComplete: boolean;
    subquestsComplete: string[];
}

export interface XpAward {
    sheetId: string;
    xpAdd: number;
    reason: string;
    awardKey: string;
}

export interface AutoXpAwardContext {
    threadId: string;
    diff: BookkeepingDiff;
    scenario?: Scenario;
}

export interface ApplyXpResult {
    levelUps: LevelUpChange[];
    awardedKeys: string[];
    totalXpBySheet: Record<string, number>;
}

const LOW_LEVEL_XP_CAP = 150;

function cloneEntityStates(states: Record<string, EntityRuntimeState>): Record<string, EntityRuntimeState> {
    return { ...states };
}

export function captureAwardSnapshot(game: GameRecord): AwardSnapshot {
    const levelState = getActiveLevelState(game);
    const progress = game.dnd.objectiveProgress;
    return {
        entityStates: cloneEntityStates(levelState?.revealState.entityStates ?? {}),
        primaryComplete: progress?.primaryComplete ?? false,
        subquestsComplete: [...(progress?.subquestsComplete ?? [])]
    };
}

function hasAwardKey(game: GameRecord, key: string): boolean {
    return (game.dnd.xpAwardedKeys ?? []).includes(key);
}

function averagePartyLevel(game: GameRecord, sheetIds: string[]): number {
    if (sheetIds.length === 0) return 1;
    let sum = 0;
    for (const id of sheetIds) {
        sum += game.dnd.sheets[id]?.level ?? 1;
    }
    return sum / sheetIds.length;
}

function scaledAward(min: number, max: number, avgLevel: number): number {
    const t = Math.min(1, (avgLevel - 1) / 3);
    return Math.round(min + t * (max - min));
}

function splitXpAmongParty(total: number, partySize: number): number {
    if (partySize <= 0) return total;
    return Math.max(1, Math.floor(total / partySize));
}

function findBlueprintEntity(game: GameRecord, entityId: string): BlueprintEntity | undefined {
    const levelState = getActiveLevelState(game);
    return levelState?.blueprint.entities.find((e) => e.id === entityId);
}

function detectEntityTransitions(
    game: GameRecord,
    snapshot: AwardSnapshot,
    ctx: AutoXpAwardContext
): { key: string; totalXp: number; reason: string }[] {
    if (!isBlueprintMode(game)) return [];

    const levelState = getActiveLevelState(game);
    if (!levelState) return [];

    const current = levelState.revealState.entityStates;
    const pending: { key: string; totalXp: number; reason: string }[] = [];

    const checkTransition = (
        entityId: string,
        newState: EntityRuntimeState,
        prevState: EntityRuntimeState | undefined
    ) => {
        if (prevState === newState) return;

        const entity = findBlueprintEntity(game, entityId);
        if (!entity) return;

        const avgLevel = averagePartyLevel(
            game,
            Object.keys(game.dnd.sheets)
        );

        if (newState === 'defeated' && entity.kind === 'monster' && prevState !== 'defeated') {
            const key = `monster:${entityId}`;
            if (!hasAwardKey(game, key)) {
                pending.push({
                    key,
                    totalXp: encounterXp(entity),
                    reason: 'combat'
                });
            }
        } else if (newState === 'disarmed' && entity.kind === 'trap' && prevState !== 'disarmed') {
            const key = `trap:${entityId}`;
            if (!hasAwardKey(game, key)) {
                pending.push({
                    key,
                    totalXp: scaledAward(25, 75, avgLevel),
                    reason: 'discovery'
                });
            }
        } else if (newState === 'solved' && entity.kind === 'puzzle' && prevState !== 'solved') {
            const key = `puzzle:${entityId}`;
            if (!hasAwardKey(game, key)) {
                pending.push({
                    key,
                    totalXp: scaledAward(50, 100, avgLevel),
                    reason: 'discovery'
                });
            }
        } else if (newState === 'looted' && entity.kind === 'treasure' && prevState !== 'looted') {
            const key = `treasure:${entityId}`;
            if (!hasAwardKey(game, key)) {
                pending.push({
                    key,
                    totalXp: scaledAward(0, 25, avgLevel),
                    reason: 'loot'
                });
            }
        }
    };

    for (const entry of ctx.diff.mapUpdate?.entityStates ?? []) {
        const entityId = entry.entityId.trim();
        checkTransition(entityId, entry.state, snapshot.entityStates[entityId]);
    }

    for (const [entityId, state] of Object.entries(current)) {
        const prev = snapshot.entityStates[entityId];
        if (prev !== state) {
            checkTransition(entityId, state, prev);
        }
    }

    const seen = new Set<string>();
    return pending.filter((p) => {
        if (seen.has(p.key)) return false;
        seen.add(p.key);
        return p.totalXp > 0;
    });
}

function detectObjectiveAwards(
    game: GameRecord,
    snapshot: AwardSnapshot,
    ctx: AutoXpAwardContext
): { key: string; totalXp: number; reason: string }[] {
    const pending: { key: string; totalXp: number; reason: string }[] = [];
    const progress = game.dnd.objectiveProgress;
    if (!progress) return pending;

    const sheetIds = Object.keys(game.dnd.sheets);
    const avgLevel = averagePartyLevel(game, sheetIds);

    const update = ctx.diff.objectiveUpdate;
    if (update?.primaryComplete && !snapshot.primaryComplete) {
        const key = 'primary:objective';
        if (!hasAwardKey(game, key)) {
            pending.push({
                key,
                totalXp: scaledAward(200, 400, avgLevel),
                reason: 'discovery'
            });
        }
    }

    if (update?.subquestComplete) {
        const subId = update.subquestComplete;
        if (!snapshot.subquestsComplete.includes(subId)) {
            const key = `subquest:${subId}`;
            if (!hasAwardKey(game, key)) {
                pending.push({
                    key,
                    totalXp: scaledAward(75, 150, avgLevel),
                    reason: 'discovery'
                });
            }
        }
    }

    return pending;
}

function collectMonsterTerms(entity: BlueprintEntity): string[] {
    const terms = new Set<string>();
    const normalizedEntityId = (entity.entityId ?? '').toLowerCase().replace(/[_-]+/g, ' ').trim();
    const normalizedLabel = entity.label.toLowerCase().replace(/[^a-z0-9\s]+/g, ' ');
    for (const source of [normalizedEntityId, normalizedLabel]) {
        if (!source) continue;
        for (const token of source.split(/\s+/)) {
            if (token.length >= 4) terms.add(token);
        }
    }
    return [...terms];
}

function detectCombatNarrativeMonsterAwards(
    game: GameRecord,
    snapshot: AwardSnapshot,
    ctx: AutoXpAwardContext
): { key: string; totalXp: number; reason: string }[] {
    if (!isBlueprintMode(game)) return [];
    const levelState = getActiveLevelState(game);
    const map = game.dnd.explorationMap;
    if (!levelState || !map) return [];

    const witnessingSlots = slotsWitnessingThread(game, ctx.threadId).map(String);
    const witnessingRooms = new Set(
        witnessingSlots
            .map((slot) => map.positions[slot])
            .filter((roomId): roomId is string => Boolean(roomId))
    );
    if (witnessingRooms.size === 0) return [];

    const combatText = ctx.diff.events
        .filter((ev) => ev.kind === 'combat')
        .map((ev) => ev.text.toLowerCase())
        .join('\n');
    if (!combatText.trim()) return [];

    const pending: { key: string; totalXp: number; reason: string }[] = [];
    for (const entity of levelState.blueprint.entities) {
        if (entity.kind !== 'monster') continue;
        if (!witnessingRooms.has(entity.roomId)) continue;
        if ((snapshot.entityStates[entity.id] ?? 'hidden') === 'defeated') continue;
        if (levelState.revealState.entityStates[entity.id] === 'defeated') continue;

        const key = `monster:${entity.id}`;
        if (hasAwardKey(game, key)) continue;

        const terms = collectMonsterTerms(entity);
        if (terms.length === 0) continue;
        if (!terms.some((term) => combatText.includes(term))) continue;

        pending.push({
            key,
            totalXp: encounterXp(entity),
            reason: 'combat'
        });
    }
    return pending;
}

function perTurnXpCap(sheet: { level: number; xp?: number }): number {
    const toNext = xpToReachLevel(sheet.level);
    const roomToNext = toNext !== null ? toNext - (sheet.xp ?? 0) : LOW_LEVEL_XP_CAP;
    return Math.min(Math.max(1, roomToNext), LOW_LEVEL_XP_CAP);
}

export function computeAutoXpAwards(
    game: GameRecord,
    snapshot: AwardSnapshot,
    ctx: AutoXpAwardContext
): XpAward[] {
    const witnessingSlots = slotsWitnessingThread(game, ctx.threadId).map(String);
    if (witnessingSlots.length === 0) return [];

    const rawPools = [
        ...detectEntityTransitions(game, snapshot, ctx),
        ...detectCombatNarrativeMonsterAwards(game, snapshot, ctx),
        ...detectObjectiveAwards(game, snapshot, ctx)
    ];
    if (rawPools.length === 0) return [];
    const poolByKey = new Map<string, { key: string; totalXp: number; reason: string }>();
    for (const pool of rawPools) {
        if (!poolByKey.has(pool.key)) poolByKey.set(pool.key, pool);
    }
    const pools = [...poolByKey.values()];

    const awards: XpAward[] = [];
    const xpThisTurn: Record<string, number> = {};

    for (const pool of pools) {
        const perPc = splitXpAmongParty(pool.totalXp, witnessingSlots.length);
        for (const sheetId of witnessingSlots) {
            const sheet = game.dnd.sheets[sheetId];
            if (!sheet) continue;

            const cap = perTurnXpCap(sheet);
            const already = xpThisTurn[sheetId] ?? 0;
            const grant = Math.min(perPc, Math.max(0, cap - already));
            if (grant <= 0) continue;

            xpThisTurn[sheetId] = already + grant;
            awards.push({
                sheetId,
                xpAdd: grant,
                reason: pool.reason,
                awardKey: pool.key
            });
        }
    }

    return awards;
}

export function applyXpAndLevelUps(game: GameRecord, awards: XpAward[]): ApplyXpResult {
    const levelUps: LevelUpChange[] = [];
    const awardedKeys: string[] = [];
    const totalXpBySheet: Record<string, number> = {};
    const keysGranted = new Set<string>();

    for (const award of awards) {
        const sheet = game.dnd.sheets[award.sheetId];
        if (!sheet) continue;

        sheet.xp = (sheet.xp ?? 0) + award.xpAdd;
        totalXpBySheet[award.sheetId] = (totalXpBySheet[award.sheetId] ?? 0) + award.xpAdd;

        if (!keysGranted.has(award.awardKey)) {
            keysGranted.add(award.awardKey);
            awardedKeys.push(award.awardKey);
        }
    }

    for (const sheetId of Object.keys(totalXpBySheet)) {
        const sheet = game.dnd.sheets[sheetId];
        if (!sheet) continue;
        const change = levelUpSheetFromXp(sheet);
        if (change) levelUps.push(change);
    }

    if (awardedKeys.length > 0) {
        game.dnd.xpAwardedKeys = [...(game.dnd.xpAwardedKeys ?? []), ...awardedKeys];
    }

    return { levelUps, awardedKeys, totalXpBySheet };
}

export function appendXpAwardEvent(
    game: GameRecord,
    awards: XpAward[],
    now: number,
    threadId: string
): void {
    if (awards.length === 0) return;

    const hasCombat = awards.some((a) => a.reason === 'combat');
    game.dnd.log.recentEvents.push({
        t: now,
        kind: hasCombat ? 'combat' : 'discovery',
        text: hasCombat ? 'The party gains experience from the encounter.' : 'The party gains experience.',
        actors: [],
        threadId
    });
}
