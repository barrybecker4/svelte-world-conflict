import type { GameRecord, NomicGameState } from '$lib/game/types';
import type { StandingRule } from '$lib/game/dsl/types';
import { playerIdFromSlot } from '$lib/game/types';
import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, MIN_PLAYERS_TO_START } from './constants';

export type RosterSlotKind = 'human' | 'ai';

export interface GameRosterSlot {
    kind: RosterSlotKind;
    /** Display name; empty for human means an open seat until someone joins. */
    name?: string;
}

const starterRules: StandingRule[] = [
    {
        id: 'starter-meta',
        title: 'Mutability (meta)',
        mutable: false,
        dsl: {
            when: { type: 'proposalPassed' },
            who: { type: 'proposer' },
            then: [{ type: 'adjustPoints', delta: 1 }]
        }
    },
    {
        id: 'starter-consolation',
        title: 'Failed proposal',
        mutable: true,
        dsl: {
            when: { type: 'proposalFailed' },
            who: { type: 'proposer' },
            then: [{ type: 'adjustPoints', delta: -1 }]
        }
    }
];

function emptyPlayer(slotIndex: number, color: string) {
    return {
        id: playerIdFromSlot(slotIndex),
        slotIndex,
        name: '',
        color,
        score: 0,
        cannotEarnUntil: null as null
    };
}

export function createInitialNomicState(maxPlayers: number): NomicGameState {
    const players = Array.from({ length: maxPlayers }, (_, i) => emptyPlayer(i, '#6b7280'));
    const turnOrder = players.map((p) => p.id);
    return {
        rules: starterRules.map((r) => ({ ...r, dsl: { ...r.dsl, then: [...r.dsl.then] } })),
        players,
        turn: { turnOrder, currentIndex: 0 },
        votingThreshold: 'majority',
        activeProposal: null,
        queue: [],
        lastResolvedAt: Date.now()
    };
}

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    hostSlotIndex: number,
    maxPlayers: number,
    playerColors: string[],
    roster?: ReadonlyArray<GameRosterSlot>
): GameRecord {
    const colorAt = (i: number) => playerColors[i % playerColors.length] ?? playerColors[0]!;
    const now = Date.now();

    if (roster?.length) {
        const mp = roster.length;
        const nomic = createInitialNomicState(mp);
        for (let i = 0; i < mp; i++) {
            const spec = roster[i]!;
            const color = colorAt(i);
            if (spec.kind === 'ai') {
                const nm = spec.name?.trim() || `CPU ${i + 1}`;
                nomic.players[i] = {
                    id: playerIdFromSlot(i),
                    slotIndex: i,
                    name: nm,
                    color,
                    score: 0,
                    cannotEarnUntil: null,
                    isAi: true
                };
            } else {
                const nm =
                    i === hostSlotIndex
                        ? hostName.trim()
                        : (spec.name?.trim() ?? '');
                nomic.players[i] = {
                    id: playerIdFromSlot(i),
                    slotIndex: i,
                    name: nm,
                    color,
                    score: 0,
                    cannotEarnUntil: null,
                    isAi: false
                };
            }
        }

        return {
            gameId,
            status: 'PENDING',
            hostSlotIndex,
            maxPlayers: mp,
            createdAt: now,
            players: nomic.players,
            nomic,
            activity: [{ at: now, message: `Game created by ${hostName.trim()}.` }],
            rngSeed: Math.floor(Math.random() * 0xffffffff),
            rngCounter: 0
        };
    }

    const mp = Math.min(Math.max(maxPlayers, MIN_PLAYERS_TO_START), playerColors.length, MAX_PLAYERS);
    const nomic = createInitialNomicState(mp);
    const host = {
        id: playerIdFromSlot(hostSlotIndex),
        slotIndex: hostSlotIndex,
        name: hostName,
        color: colorAt(hostSlotIndex),
        score: 0,
        cannotEarnUntil: null as null
    };
    nomic.players[hostSlotIndex] = host;
    return {
        gameId,
        status: 'PENDING',
        hostSlotIndex,
        maxPlayers: mp,
        createdAt: now,
        players: nomic.players,
        nomic,
        activity: [{ at: now, message: `Game created by ${hostName}.` }],
        rngSeed: Math.floor(Math.random() * 0xffffffff),
        rngCounter: 0
    };
}

export function defaultMaxPlayers(): number {
    return DEFAULT_MAX_PLAYERS;
}
