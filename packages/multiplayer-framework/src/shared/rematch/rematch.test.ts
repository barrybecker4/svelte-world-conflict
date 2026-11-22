import { describe, expect, it } from 'vitest';
import {
    applyClientFinishedGameState,
    claimRematchSeat,
    countNamedHumans,
    isRematchSourceReady,
    isSeatedPlayer,
    linkRematchOnSource,
    markRematchArrival,
    namedHumanSeatIndexes,
    openAbsentHumanRematchSlots,
    openAbsentNamedSeatHumans,
    parseRematchBody,
    promoteFinishedToCompleted,
    seatedPlayersForRematchCreate,
    shouldAutoStartRematch,
    type RematchGameWithPending
} from './index';

function game(
    partial: Partial<RematchGameWithPending> & { players: RematchGameWithPending['players'] }
): RematchGameWithPending {
    return {
        status: 'PENDING',
        rematchArrivedSlots: [],
        ...partial
    };
}

describe('isSeatedPlayer / namedHumanSeatIndexes', () => {
    it('requires a named seat', () => {
        const g = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: '' }
            ]
        });
        expect(isSeatedPlayer(g, 0)).toBe(true);
        expect(isSeatedPlayer(g, 1)).toBe(false);
    });

    it('ignores AI when listing human seats', () => {
        const g = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Bot', isAI: true },
                { slotIndex: 2, name: 'Guest' }
            ]
        });
        expect(namedHumanSeatIndexes(g)).toEqual([0, 2]);
        expect(countNamedHumans(g)).toBe(2);
        expect(shouldAutoStartRematch(g)).toBe(false);
    });

    it('auto-starts when only one human (AI allowed)', () => {
        const g = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Bot', isAI: true }
            ]
        });
        expect(shouldAutoStartRematch(g)).toBe(true);
    });

    it('does not auto-start when Open seats remain', () => {
        const g = game({
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        });
        expect(shouldAutoStartRematch(g)).toBe(false);
    });
});

describe('markRematchArrival', () => {
    it('reports allArrived when every human is present; ignores AI', () => {
        const rematch = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Bot', isAI: true },
                { slotIndex: 2, name: 'Guest' }
            ]
        });

        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.allArrived).toBe(false);
        expect(rematch.rematchArrivedSlots).toEqual([0]);

        const second = markRematchArrival(rematch, 2, 1002);
        expect(second.allArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0, 2]);
    });

    it('does not report allArrived while Open seats remain', () => {
        const rematch = game({
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        });
        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.allArrived).toBe(false);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Guest' }
            ]
        });
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.allArrived).toBe(false);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });

    it('ignores empty seats', () => {
        const rematch = game({
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Guest' },
                { slotIndex: 2, name: '' }
            ]
        });
        markRematchArrival(rematch, 0, 1001);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.allArrived).toBe(true);
    });
});

describe('linkRematchOnSource', () => {
    it('links rematchGameId on COMPLETED source', () => {
        const source = game({
            status: 'COMPLETED',
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        const result = linkRematchOnSource(source, 0, 'new-id', 50);
        expect(result).toEqual({ ok: true, data: { rematchGameId: 'new-id', created: true } });
        expect(source.rematchGameId).toBe('new-id');
        expect(source.lastUpdateAt).toBe(50);
    });

    it('promotes ACTIVE+RESULTS party games then links', () => {
        const source = game({
            status: 'ACTIVE',
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        const getPlayPhase = () => 'RESULTS';
        const result = linkRematchOnSource(source, 0, 'new-id', 50, getPlayPhase);
        expect(result).toEqual({ ok: true, data: { rematchGameId: 'new-id', created: true } });
        expect(source.status).toBe('COMPLETED');
        expect(source.rematchGameId).toBe('new-id');
    });

    it('promotes ACTIVE+finished arena games then links', () => {
        const source = game({
            status: 'ACTIVE',
            gameState: { phase: 'finished' },
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        const result = linkRematchOnSource(source, 0, 'new-id', 50);
        expect(result).toEqual({ ok: true, data: { rematchGameId: 'new-id', created: true } });
        expect(source.status).toBe('COMPLETED');
        expect(source.rematchGameId).toBe('new-id');
    });

    it('is idempotent when already linked', () => {
        const source = game({
            status: 'COMPLETED',
            rematchGameId: 'existing',
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        const result = linkRematchOnSource(source, 0, 'other', 50);
        expect(result).toEqual({
            ok: true,
            data: { rematchGameId: 'existing', created: false }
        });
        expect(source.rematchGameId).toBe('existing');
    });

    it('rejects non-completed and empty seats', () => {
        const active = game({
            status: 'ACTIVE',
            gameState: { phase: 'playing' },
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        expect(linkRematchOnSource(active, 0, 'x').ok).toBe(false);

        const completed = game({
            status: 'COMPLETED',
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: '' }
            ]
        });
        expect(linkRematchOnSource(completed, 1, 'x')).toEqual({
            ok: false,
            status: 403,
            error: 'Invalid player slot'
        });
    });
});

describe('isRematchSourceReady / promoteFinishedToCompleted', () => {
    it('treats ACTIVE+RESULTS as rematch-ready when getPlayPhase says RESULTS', () => {
        const g = game({
            status: 'ACTIVE',
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        const getPlayPhase = () => 'RESULTS';
        expect(isRematchSourceReady(g)).toBe(false);
        expect(isRematchSourceReady(g, getPlayPhase)).toBe(true);
        expect(promoteFinishedToCompleted(g, 99, getPlayPhase)).toBe(true);
        expect(g.status).toBe('COMPLETED');
        expect(g.lastUpdateAt).toBe(99);
    });

    it('treats ACTIVE+finished as rematch-ready', () => {
        const g = game({
            status: 'ACTIVE',
            gameState: { phase: 'finished' },
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        expect(isRematchSourceReady(g)).toBe(true);
        expect(promoteFinishedToCompleted(g, 99)).toBe(true);
        expect(g.status).toBe('COMPLETED');
        expect(g.lastUpdateAt).toBe(99);
    });

    it('rejects ACTIVE while still playing', () => {
        const g = game({
            status: 'ACTIVE',
            gameState: { phase: 'playing' },
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        expect(isRematchSourceReady(g)).toBe(false);
        expect(promoteFinishedToCompleted(g)).toBe(false);
    });

    it('applies client finished gameState onto stale ACTIVE source', () => {
        const g = game({
            status: 'ACTIVE',
            gameState: { phase: 'playing' },
            players: [{ slotIndex: 0, name: 'Host' }]
        });
        expect(
            applyClientFinishedGameState(
                g,
                {
                    phase: 'finished',
                    players: [
                        { slotIndex: 0, name: 'Host' },
                        { slotIndex: 1, name: 'Guest' }
                    ]
                },
                42
            )
        ).toBe(true);
        expect(g.status).toBe('COMPLETED');
        expect(g.gameState?.phase).toBe('finished');
        expect(g.players).toHaveLength(2);
        expect(g.lastUpdateAt).toBe(42);
    });
});

describe('parseRematchBody', () => {
    it('parses playerSlotIndex', () => {
        expect(parseRematchBody({ playerSlotIndex: 0 })).toEqual({
            ok: true,
            value: { playerSlotIndex: 0 }
        });
        expect(parseRematchBody({}).ok).toBe(false);
    });
});

describe('openAbsentHumanRematchSlots / claimRematchSeat', () => {
    it('converts non-initiator humans to Open and seats initiator + AI', () => {
        const slots = openAbsentHumanRematchSlots(
            [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Set', name: 'Guest' },
                { slotIndex: 2, type: 'AI', name: 'Bot' }
            ],
            0
        );
        expect(slots).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'Open', reservedFor: 'Guest' },
            { slotIndex: 2, type: 'AI', name: 'Bot' }
        ]);
        expect(
            seatedPlayersForRematchCreate(
                [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'Guest' },
                    { slotIndex: 2, name: 'Bot', isAI: true }
                ],
                0
            ).map(p => p.name)
        ).toEqual(['Host', 'Bot']);
        expect(
            openAbsentNamedSeatHumans(
                [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: 'Guest' },
                    { slotIndex: 2, name: 'Bot', isAI: true }
                ],
                0
            ).map(p => p.name)
        ).toEqual(['Host', '', 'Bot']);
    });

    it('claims an Open configured seat for a returning peer', () => {
        const rematch = game({
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        });
        expect(claimRematchSeat(rematch, 1, { slotIndex: 1, name: 'Guest' })).toBe('claimed');
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.pendingConfiguration?.playerSlots?.[1]).toMatchObject({
            type: 'Set',
            name: 'Guest'
        });
        expect(claimRematchSeat(rematch, 1, { slotIndex: 1, name: 'Guest' })).toBe('already_seated');
    });

    it('allArrived after claim when peer already arrived', () => {
        const rematch = game({
            players: [{ slotIndex: 0, name: 'Host' }],
            rematchArrivedSlots: [0],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        });
        expect(claimRematchSeat(rematch, 1, { slotIndex: 1, name: 'Guest' })).toBe('claimed');
        const arrived = markRematchArrival(rematch, 1, 2000);
        expect(arrived.allArrived).toBe(true);
    });
});
