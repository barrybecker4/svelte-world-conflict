import type { ClientStorage } from '../client/clientStorage';
import { findPlayerSlotByName } from '../pending/seats';
import { resolveGameLoad, type GameUiPhase } from './resolveGameLoad';
import { saveNamedSeatPlayerSession } from './namedSeatPlayerSession';

type NamedSeatGamePlayer = {
    slotIndex: number;
    name?: string | null;
    color?: string;
};

export type NamedSeatGame = {
    status: string;
    players: NamedSeatGamePlayer[];
};

export type LoadNamedSeatGameResult<TGame extends NamedSeatGame> =
    | { kind: 'skip' }
    | { kind: 'error'; message: string }
    | {
          kind: 'loaded';
          game: TGame;
          slotIndex: number | null;
          myPlayerName: string | null;
          uiPhase: GameUiPhase;
      };

export async function loadNamedSeatGame<TGame extends NamedSeatGame>(options: {
    gameId: string;
    storage: ClientStorage;
    fetchGame: (slotIndex: number | null) => Promise<TGame>;
    currentUiPhase: GameUiPhase;
    silent: boolean;
    persistSlotOnNameMatch?: boolean;
}): Promise<LoadNamedSeatGameResult<TGame>> {
    const creator = options.storage.loadGameCreator(options.gameId);
    const playerName = creator?.playerName ?? options.storage.loadPlayerName() ?? null;
    let slot = creator?.playerSlotIndex ?? null;
    const data = await options.fetchGame(slot);
    const resolved = resolveGameLoad({
        data,
        slotIndex: slot,
        currentUiPhase: options.currentUiPhase,
        silent: options.silent
    });

    if (resolved.kind === 'skip') {
        return { kind: 'skip' };
    }
    if (resolved.kind === 'error') {
        return { kind: 'error', message: resolved.message };
    }

    if (resolved.game.status === 'PENDING' && playerName) {
        const slotByName = findPlayerSlotByName(resolved.game.players, playerName);
        if (slotByName !== null) {
            slot = slotByName;
            if (
                options.persistSlotOnNameMatch &&
                creator?.playerSlotIndex !== slotByName &&
                playerName
            ) {
                saveNamedSeatPlayerSession(options.storage, options.gameId, {
                    slotIndex: slotByName,
                    name: playerName
                });
            }
        }
    }

    return {
        kind: 'loaded',
        game: resolved.game,
        slotIndex: slot,
        myPlayerName: playerName,
        uiPhase: resolved.uiPhase
    };
}
