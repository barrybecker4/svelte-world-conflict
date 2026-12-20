import type { GameRecord as CoreGameRecord, OpenGameInfo as CoreOpenGameInfo } from '@dnd/game-core/types';

// Invitations belong to the multiplayer app, not the adventure rules.
export type GameRecord = CoreGameRecord & { roomCode?: string };
export type OpenGameInfo = CoreOpenGameInfo & { roomCode?: string };
