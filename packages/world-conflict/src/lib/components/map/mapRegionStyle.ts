import type { Region, Player, GameStateData } from '$lib/game/entities/gameTypes';
import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
import { getMaxMovableSoldiers } from '$lib/game/mechanics/moveSystemValidation';

export function getBorderColor(region: Region, selectedRegion: Region | null): string {
    if (selectedRegion && selectedRegion.index === region.index) return '#facc15';
    return '#4a5568';
}

export function getBorderWidth(region: Region, selectedRegion: Region | null): number {
    if (selectedRegion && selectedRegion.index === region.index) return 3;
    return 1;
}

export function getInnerBorderColor(
    region: Region,
    gameState: GameStateData | null,
    currentPlayer: Player | null,
    isSelected: boolean,
    isValidTarget: boolean,
    isWinnerRegion: boolean
): string {
    if (!gameState?.ownersByRegion) return '';
    const ownerIndex = gameState.ownersByRegion[region.index];
    if (isWinnerRegion && gameState.endResult) return '#fff';
    if ((ownerIndex === undefined || ownerIndex === -1) && isValidTarget && currentPlayer) {
        return getPlayerConfig(currentPlayer.slotIndex).highlightEnd;
    }
    if (ownerIndex === undefined || ownerIndex === -1) return '';
    const config = getPlayerConfig(ownerIndex);
    if (isSelected) return '#fff';
    if (isValidTarget) return '#ffd700';
    return '#fff';
}

export function canHighlightForTurn(
    region: Region,
    gameState: GameStateData | null,
    currentTurnPlayer: Player | null,
    currentPlayer: Player | null,
    showTurnHighlights: boolean,
    effectivePreviewMode: boolean
): boolean {
    if (!showTurnHighlights || effectivePreviewMode) return false;
    if (!gameState || gameState.movesRemaining <= 0) return false;
    const playerToHighlight = currentTurnPlayer || currentPlayer;
    if (!playerToHighlight) return false;
    if (gameState.endResult) return false;
    if (playerToHighlight.slotIndex !== gameState.currentPlayerSlot) return false;
    const isOwnedByCurrentPlayer = gameState.ownersByRegion?.[region.index] === gameState.currentPlayerSlot;
    const soldierCount = gameState.soldiersByRegion?.[region.index]?.length || 0;
    const hasMovableSoldiers = getMaxMovableSoldiers(soldierCount) > 0;
    const wasConqueredThisTurn = gameState.conqueredRegions?.includes(region.index) || false;
    return isOwnedByCurrentPlayer && hasMovableSoldiers && !wasConqueredThisTurn;
}

export function isWinnerRegion(region: Region, gameState: GameStateData | null): boolean {
    if (!gameState?.endResult || gameState.endResult === 'DRAWN_GAME') return false;
    const ownerIndex = gameState.ownersByRegion?.[region.index];
    return ownerIndex === gameState.endResult.slotIndex;
}

export function canInteractBase(
    effectivePreviewMode: boolean,
    gameState: GameStateData | null,
    currentPlayer: Player | null,
    battleInProgress: boolean
): boolean {
    if (effectivePreviewMode) return false;
    if (gameState?.endResult) return false;
    if (battleInProgress) return false;
    if (!gameState) return false;
    if (!currentPlayer || currentPlayer.slotIndex !== gameState.currentPlayerSlot) return false;
    return true;
}

export function canInteract(
    effectivePreviewMode: boolean,
    gameState: GameStateData | null,
    currentPlayer: Player | null,
    battleInProgress: boolean
): boolean {
    return (
        canInteractBase(effectivePreviewMode, gameState, currentPlayer, battleInProgress) &&
        (gameState?.movesRemaining ?? 0) > 0
    );
}

export function canInteractWithTemple(
    effectivePreviewMode: boolean,
    gameState: GameStateData | null,
    currentPlayer: Player | null,
    battleInProgress: boolean
): boolean {
    return canInteractBase(effectivePreviewMode, gameState, currentPlayer, battleInProgress);
}
