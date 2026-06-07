import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { createNewGameRecord, defaultMaxPlayers, type GameRosterSlot } from '$lib/game/initialState';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { MAX_PLAYERS, MIN_PLAYERS_TO_START, PLAYER_COLORS } from '$lib/game/constants';

function parseRoster(raw: unknown): GameRosterSlot[] | null {
    if (!Array.isArray(raw)) return null;
    const out: GameRosterSlot[] = [];
    for (const row of raw) {
        if (typeof row !== 'object' || row === null) return null;
        const kind = (row as { kind?: unknown }).kind;
        if (kind !== 'human' && kind !== 'ai') return null;
        const nameField = (row as { name?: unknown }).name;
        const name = typeof nameField === 'string' ? nameField : undefined;
        out.push({ kind, name });
    }
    return out;
}

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            roster?: unknown;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameId = generateGameId();

        const roster = parseRoster(body.roster);
        let game;
        if (roster) {
            if (roster.length < MIN_PLAYERS_TO_START || roster.length > MAX_PLAYERS) {
                return json(
                    { error: `Roster must have between ${MIN_PLAYERS_TO_START} and ${MAX_PLAYERS} players` },
                    { status: 400 }
                );
            }
            if (roster[0]!.kind !== 'human') {
                return json({ error: 'The host must be a human player' }, { status: 400 });
            }

            const seen = new Set<string>([playerName.toLowerCase()]);
            for (let i = 1; i < roster.length; i++) {
                const r = roster[i]!;
                if (r.kind === 'human') {
                    const nm = r.name?.trim();
                    if (nm) {
                        const k = nm.toLowerCase();
                        if (seen.has(k)) {
                            return json({ error: 'Duplicate player names in roster' }, { status: 400 });
                        }
                        seen.add(k);
                    }
                } else {
                    const nm = r.name?.trim();
                    if (nm) {
                        const k = nm.toLowerCase();
                        if (seen.has(k)) {
                            return json({ error: 'Duplicate player names in roster' }, { status: 400 });
                        }
                        seen.add(k);
                    }
                }
            }

            game = createNewGameRecord(gameId, playerName, 0, roster.length, PLAYER_COLORS, roster);
        } else {
            const maxPlayers = Math.min(
                MAX_PLAYERS,
                PLAYER_COLORS.length,
                Math.max(
                    MIN_PLAYERS_TO_START,
                    typeof body.maxPlayers === 'number' ? body.maxPlayers : defaultMaxPlayers()
                )
            );
            game = createNewGameRecord(gameId, playerName, 0, maxPlayers, PLAYER_COLORS);
        }

        const storage = GameStorage.create(platform!);
        await storage.saveGame(game);

        WebSocketNotifications.lobbyGameCreated(game).catch(() => {});

        return json({
            gameId,
            playerSlotIndex: 0,
            player: game.players[0],
            game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
