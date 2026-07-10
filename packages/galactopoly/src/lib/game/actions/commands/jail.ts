import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { createPlayerEvent, type PlayerEventPayload } from '$lib/game/utils/playerEventFactory';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import { addReplayToState, type DiceRoll } from '$lib/game/utils/movementReplayUtils';
import { processAutomaticLandingActions } from '$lib/game/utils/landingProcessing';
import { collectMovementLogEvents } from '$lib/game/utils/movementLogEvents';
import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
import type { ApplyGalactopolyResult } from '../types';
import { createJailSentEvent, requireCurrentTurn, requirePlayer } from './helpers';
import { jailReleaseMovement } from './movement';

type JailAction = 'pay' | 'use-card' | 'roll-doubles';

type JailResultMeta = { forcedPayment?: boolean; roll?: { total: number }; isDoubles?: boolean };

function executeJailAction(gs: GalactopolyGameState, playerSlot: number, action: JailAction) {
    if (action === 'pay') return JailManager.payToGetOut(gs, playerSlot);
    if (action === 'use-card') {
        const result = JailManager.useGetOutOfJailCard(gs, playerSlot);
        gs.state.hasRolled = false;
        return result;
    }
    if (action === 'roll-doubles') return JailManager.rollDoubles(gs, playerSlot);
    throw new Error('Invalid jail action');
}

function tryActionLabel(action: JailAction): string {
    if (action === 'pay') return 'paying fine';
    if (action === 'use-card') return 'using card';
    return 'rolling dice';
}

function jailRollOutcomeMessage(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    jailResult: JailResultMeta,
    success: boolean
): string {
    if (jailResult.forcedPayment && jailResult.roll) {
        return `${formatPlayerNameForLog(player.name, playerSlot)} failed to roll doubles on third try. They pay $50 and move ${jailResult.roll.total}`;
    }
    if (success) {
        return `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles and gets out of jail`;
    }
    return `${formatPlayerNameForLog(player.name, playerSlot)} attempts to roll doubles`;
}

function jailActionOutcomeMessage(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    action: JailAction,
    jailResult: JailResultMeta,
    success: boolean
): string {
    if (action === 'pay') {
        return `${formatPlayerNameForLog(player.name, playerSlot)} pays 50 credits to get out of jail`;
    }
    if (action === 'use-card') {
        return `${formatPlayerNameForLog(player.name, playerSlot)} uses a Get Out of Jail Free card`;
    }
    return jailRollOutcomeMessage(player, playerSlot, jailResult, success);
}

function jailTryEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    action: JailAction
): PlayerEventPayload {
    const label = tryActionLabel(action);
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'jail-action',
        `${formatPlayerNameForLog(player.name, playerSlot)} tries to get out of prison (${label})`
    );
}

function jailSuccessEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    action: JailAction
): PlayerEventPayload {
    const label = tryActionLabel(action);
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'jail-action',
        `${formatPlayerNameForLog(player.name, playerSlot)} successfully got out of prison (${label})`
    );
}

function buildJailEventSequence(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    action: JailAction,
    jailResult: JailResultMeta,
    success: boolean,
    stillInJail: boolean,
    extraEvents: PlayerEventPayload[]
): PlayerEventPayload[] {
    const events = [
        jailTryEvent(player, playerSlot, action),
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'jail-action',
            jailActionOutcomeMessage(player, playerSlot, action, jailResult, success)
        )
    ];
    if (!stillInJail) events.push(jailSuccessEvent(player, playerSlot, action));
    events.push(...extraEvents);
    return events;
}

function appendLandingEvents(
    gs: GalactopolyGameState,
    playerSlot: number,
    player: ReturnType<typeof requirePlayer>,
    landingAction: LandingAction | null,
    extraEvents: PlayerEventPayload[]
): void {
    if (landingAction?.type === 'go-to-jail') {
        extraEvents.push(createJailSentEvent(player, playerSlot, ' (landed on Go to Interstellar Prison)'));
    }
    const processed = processAutomaticLandingActions(gs, playerSlot, landingAction);
    if (processed?.playerEvent) extraEvents.push(processed.playerEvent);
}

function processReleasedFromJail(
    gs: GalactopolyGameState,
    playerSlot: number,
    player: ReturnType<typeof requirePlayer>,
    jailRoll: DiceRoll
) {
    const movement = jailReleaseMovement(gs, playerSlot, jailRoll);
    const extraEvents: PlayerEventPayload[] = collectMovementLogEvents(gs, player, playerSlot, jailRoll, {
        newPosition: gs.getPlayerPosition(playerSlot),
        passedHyperwarp: movement.passedHyperwarp,
        landingAction: movement.landingAction
    });
    appendLandingEvents(gs, playerSlot, player, movement.landingAction, extraEvents);
    addReplayToState(gs, movement.movementReplays);
    return { ...movement, extraEvents };
}

function getJailRoll(jailResult: unknown): DiceRoll | undefined {
    return (jailResult as { roll?: DiceRoll }).roll;
}

function jailPresentation(
    movementReplays: MovementReplay[],
    playerEvents: PlayerEventPayload[],
    landingAction: LandingAction | null,
    passedHyperwarp: boolean
): ApplyGalactopolyResult['presentation'] {
    return {
        movementReplays: movementReplays.length > 0 ? movementReplays : undefined,
        playerEvents,
        landingAction,
        passedHyperwarp
    };
}

export function applyJailAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    action: JailAction
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);

    const jailResult = executeJailAction(gs, playerSlot, action);
    if (!jailResult.success && jailResult.error) {
        throw new Error(jailResult.error);
    }

    const stillInJail = gs.isPlayerInJail(playerSlot);
    const success = action === 'roll-doubles' ? !stillInJail : true;
    const jailRoll = getJailRoll(jailResult);
    const meta = jailResult as JailResultMeta;

    let landingAction: LandingAction | null = null;
    let movementReplays: MovementReplay[] = [];
    let passedHyperwarp = false;
    let extraEvents: PlayerEventPayload[] = [];

    if (!stillInJail && jailRoll) {
        const released = processReleasedFromJail(gs, playerSlot, player, jailRoll);
        ({ landingAction, movementReplays, passedHyperwarp, extraEvents } = released);
    }

    const playerEvents = buildJailEventSequence(player, playerSlot, action, meta, success, stillInJail, extraEvents);

    return {
        presentation: jailPresentation(movementReplays, playerEvents, landingAction, passedHyperwarp),
        extra: { stillInJail, isDoubles: (jailResult as { isDoubles?: boolean }).isDoubles || false }
    };
}
