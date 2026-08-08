import type { MasteryQuestGameRecord } from '../types';
import { getObserverSlotIndices, getStudentSlotIndices } from '../mastery';

export function assignSlotClaim(game: MasteryQuestGameRecord, slot: number, claimId: string): void {
    if (!game.slotClaims) game.slotClaims = {};
    game.slotClaims[String(slot)] = claimId;
}

export function getSlotClaim(game: MasteryQuestGameRecord, slot: number): string | undefined {
    return game.slotClaims?.[String(slot)];
}

export function setSlotConnected(game: MasteryQuestGameRecord, slot: number, connected: boolean): void {
    if (!game.connectedSlots) game.connectedSlots = {};
    if (connected) {
        game.connectedSlots[String(slot)] = true;
    } else {
        delete game.connectedSlots[String(slot)];
    }
}

export function claimedSlotKeys(game: MasteryQuestGameRecord): string[] {
    return Object.keys(game.slotClaims ?? {});
}

export function isSlotClaimed(game: MasteryQuestGameRecord, slot: number): boolean {
    const key = String(slot);
    if (game.slotClaims?.[key]) return true;
    return (game.claimedSlots ?? []).includes(key);
}

export function countClaimedStudents(game: MasteryQuestGameRecord): number {
    return getStudentSlotIndices(game).filter(slot => isSlotClaimed(game, slot)).length;
}

export function hasOpenStudentSeat(game: MasteryQuestGameRecord): boolean {
    return getStudentSlotIndices(game).some(slot => !isSlotClaimed(game, slot));
}

export function hasOpenObserverSeat(game: MasteryQuestGameRecord): boolean {
    return getObserverSlotIndices(game).some(slot => !isSlotClaimed(game, slot));
}

export function findFirstUnclaimedObserverSlot(game: MasteryQuestGameRecord): number {
    return getObserverSlotIndices(game).find(slot => !isSlotClaimed(game, slot)) ?? -1;
}
