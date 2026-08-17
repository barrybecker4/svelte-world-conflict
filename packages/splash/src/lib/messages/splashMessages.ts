import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { SplashState } from '$lib/game/entities/gameTypes';
import type { SplashAction } from '$lib/game/actions/types';

export const SPLASH_COPY = {
    gameTitle: 'Splash',
    tagline: 'Redirect rival streams into your drain. Build dams, steal flow, win the steal race.',
    matchPlaying: 'Painting in progress',
    matchOver: 'Match over',
    resignTitle: 'Resign from match?',
    resignMessage: 'You will forfeit this match.',
    howToPaint: 'Drag on the arena to build or destroy white structures. Toggle mode in the side panel.'
} as const;

export interface SplashSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: SplashAction;
}

export type SplashGameSnapshotMessage = GameSnapshotMessage<SplashState>;

export type SplashGameActionMessage = GameActionMessage<SplashAction>;

export type SplashOutgoingMessage = SplashSubmitActionMessage | BaseMessage;
