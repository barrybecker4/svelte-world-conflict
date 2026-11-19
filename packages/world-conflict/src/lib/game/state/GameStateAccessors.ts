/**
 * Accessors and helper methods for GameStateData.
 * Extracted from GameState to keep GameState.ts focused on core lifecycle and validation.
 */
import type { Player, Region, GameStateData, Soldier, Temple } from '#lib/game/entities/gameTypes.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { TEMPLE_UPGRADES, TEMPLE_UPGRADES_BY_NAME } from '#lib/game/constants/templeUpgradeDefinitions.js';
import { nextSoldierIdForState } from '#lib/game/utils/soldierIdGenerator.js';

export class GameStateAccessors {
    constructor(public state: GameStateData) {}

    get turnNumber(): number {
        return this.state.turnNumber;
    }
    set turnNumber(value: number) {
        this.state.turnNumber = value;
    }

    get currentPlayerSlot(): number {
        return this.state.currentPlayerSlot;
    }
    set currentPlayerSlot(value: number) {
        this.state.currentPlayerSlot = value;
    }

    get numBoughtSoldiers(): number {
        return this.state.numBoughtSoldiers ?? 0;
    }
    set numBoughtSoldiers(value: number) {
        this.state.numBoughtSoldiers = value;
    }

    get conqueredRegions(): number[] {
        return this.state.conqueredRegions || [];
    }
    set conqueredRegions(value: number[]) {
        this.state.conqueredRegions = value;
    }

    get movesRemaining(): number {
        return this.state.movesRemaining;
    }
    set movesRemaining(value: number) {
        this.state.movesRemaining = value;
    }

    get gameId(): string {
        return this.state.gameId;
    }
    get id(): number {
        return this.state.id;
    }
    get players(): Player[] {
        return [...this.state.players];
    }
    get regions(): Region[] {
        return [...this.state.regions];
    }
    get ownersByRegion(): Record<number, number> {
        return { ...this.state.ownersByRegion };
    }
    get templesByRegion(): Record<number, Temple> {
        return { ...this.state.templesByRegion };
    }
    get soldiersByRegion(): Record<number, Soldier[]> {
        return { ...this.state.soldiersByRegion };
    }
    get faithByPlayer(): Record<number, number> {
        return { ...this.state.faithByPlayer };
    }
    get floatingText(): { x: number; y: number; text: string; color: string; duration: number }[] | undefined {
        return this.state.floatingText ? [...this.state.floatingText] : undefined;
    }

    get maxTurns(): number {
        return this.state.maxTurns || GAME_CONSTANTS.MAX_GAME_TURNS;
    }
    get moveTimeLimit(): number | undefined {
        return this.state.moveTimeLimit;
    }

    get endResult(): Player | 'DRAWN_GAME' | null | undefined {
        return this.state.endResult;
    }
    set endResult(value: Player | 'DRAWN_GAME' | null | undefined) {
        this.state.endResult = value;
    }

    getCurrentPlayer(): Player | undefined {
        return this.state.players.find(p => p.slotIndex === this.state.currentPlayerSlot);
    }

    getPlayerBySlotIndex(slotIndex: number): Player | undefined {
        return this.state.players.find(p => p.slotIndex === slotIndex);
    }

    getRegionOwner(regionIndex: number): number | undefined {
        return this.state.ownersByRegion[regionIndex];
    }

    setRegionOwner(regionIndex: number, playerSlotIndex: number): void {
        this.state.ownersByRegion[regionIndex] = playerSlotIndex;
    }

    clearRegionOwner(regionIndex: number): void {
        delete this.state.ownersByRegion[regionIndex];
    }

    isRegionOwnedByPlayer(regionIndex: number, playerSlotIndex: number): boolean {
        return this.state.ownersByRegion[regionIndex] === playerSlotIndex;
    }

    isOwnedBy(regionIndex: number, player: Player): boolean {
        return this.isRegionOwnedByPlayer(regionIndex, player.slotIndex);
    }

    owner(regionIndex: number): number | undefined {
        return this.getRegionOwner(regionIndex);
    }

    getRegionsOwnedByPlayer(playerSlotIndex: number): Region[] {
        return this.state.regions.filter(region => this.state.ownersByRegion[region.index] === playerSlotIndex);
    }

    getSoldiersInRegion(regionIndex: number): Soldier[] {
        if (!this.state.soldiersByRegion[regionIndex]) {
            this.state.soldiersByRegion[regionIndex] = [];
        }
        return this.state.soldiersByRegion[regionIndex];
    }

    soldiersAtRegion(regionIndex: number): Soldier[] {
        return this.getSoldiersInRegion(regionIndex);
    }

    soldierCount(regionIndex: number): number {
        return this.getSoldiersInRegion(regionIndex).length;
    }

    setSoldiersInRegion(regionIndex: number, soldiers: Soldier[]): void {
        this.state.soldiersByRegion[regionIndex] = soldiers;
    }

    addSoldiersToRegion(regionIndex: number, count: number): void {
        if (!this.state.soldiersByRegion[regionIndex]) {
            this.state.soldiersByRegion[regionIndex] = [];
        }
        // Derive new IDs from the state itself (max existing ID + 1) so the server and every
        // client replaying the same action produce identical, collision-free soldier IDs.
        // A module-level counter resets per JS isolate / page load and caused duplicate IDs.
        let nextId = nextSoldierIdForState(this.state);
        for (let i = 0; i < count; i++) {
            this.state.soldiersByRegion[regionIndex].push({ i: nextId++ });
        }
    }

    removeSoldiersFromRegion(regionIndex: number, count: number): Soldier[] {
        const soldiers = this.state.soldiersByRegion[regionIndex] || [];
        const removed = soldiers.splice(0, Math.min(count, soldiers.length));
        return removed;
    }

    getTemple(regionIndex: number): Temple | undefined {
        return this.state.templesByRegion[regionIndex];
    }

    hasTemple(regionIndex: number): boolean {
        return regionIndex in this.state.templesByRegion;
    }

    setTemple(regionIndex: number, temple: Temple): void {
        this.state.templesByRegion[regionIndex] = temple;
    }

    upgradeTemple(regionIndex: number): boolean {
        const temple = this.state.templesByRegion[regionIndex];
        if (!temple) return false;
        if (temple.level < GAME_CONSTANTS.MAX_TEMPLE_LEVEL) {
            temple.level++;
            return true;
        }
        return false;
    }

    getTempleUpgradeCount(upgradeType: { index: number }): number {
        const currentPlayer = this.getCurrentPlayer();
        if (!currentPlayer) return 0;
        return Object.values(this.state.templesByRegion).filter(temple => {
            const owner = this.state.ownersByRegion[temple.regionIndex];
            if (owner !== currentPlayer.slotIndex) return false;
            return temple.upgradeIndex !== undefined && temple.upgradeIndex === upgradeType.index;
        }).length;
    }

    getPlayerFaith(playerSlotIndex: number): number {
        return this.state.faithByPlayer[playerSlotIndex] || 0;
    }

    setPlayerFaith(playerSlotIndex: number, amount: number): void {
        this.state.faithByPlayer[playerSlotIndex] = Math.max(0, amount);
    }

    addPlayerFaith(playerSlotIndex: number, amount: number): void {
        const current = this.getPlayerFaith(playerSlotIndex);
        this.setPlayerFaith(playerSlotIndex, current + amount);
    }

    subtractPlayerFaith(playerSlotIndex: number, amount: number): boolean {
        const current = this.getPlayerFaith(playerSlotIndex);
        if (current >= amount) {
            this.setPlayerFaith(playerSlotIndex, current - amount);
            return true;
        }
        return false;
    }

    advanceTurn(): void {
        this.state.turnNumber++;
        this.state.movesRemaining = GAME_CONSTANTS.MAX_MOVES_PER_TURN;
    }

    resetMovesRemaining(): void {
        this.state.movesRemaining = GAME_CONSTANTS.MAX_MOVES_PER_TURN;
    }

    isGameComplete(): boolean {
        return this.state.endResult !== null && this.state.endResult !== undefined;
    }

    determineWinner(): Player | 'DRAWN_GAME' | null {
        const activePlayers = this.state.players.filter(player =>
            Object.values(this.state.ownersByRegion).includes(player.slotIndex)
        );
        if (activePlayers.length === 1) {
            this.state.endResult = activePlayers[0];
            return activePlayers[0];
        }
        if (activePlayers.length === 0) {
            this.state.endResult = 'DRAWN_GAME';
            return 'DRAWN_GAME';
        }
        return null;
    }

    regionCount(player: Player): number {
        return Object.values(this.state.ownersByRegion).filter(owner => owner === player.slotIndex).length;
    }

    upgradeLevel(playerSlotIndex: number | undefined, upgradeName: string): number {
        if (playerSlotIndex === undefined) return 0;
        const upgradeMap: Record<string, string> = {
            DEFENSE: 'EARTH',
            EARTH: 'EARTH',
            ATTACK: 'FIRE',
            FIRE: 'FIRE'
        };
        const targetUpgradeName = upgradeMap[upgradeName] || upgradeName;
        let maxBonusValue = 0;
        for (const [regionIndex, temple] of Object.entries(this.state.templesByRegion)) {
            const regionIdx = parseInt(regionIndex);
            if (this.state.ownersByRegion[regionIdx] === playerSlotIndex && temple?.upgradeIndex !== undefined) {
                const upgrade = TEMPLE_UPGRADES[temple.upgradeIndex];
                if (upgrade?.name === targetUpgradeName && temple.level !== undefined) {
                    const bonusValue = upgrade.level[temple.level] || 0;
                    maxBonusValue = Math.max(maxBonusValue, bonusValue);
                }
            }
        }
        return maxBonusValue;
    }

    addSoldiers(regionIndex: number, count: number): void {
        this.addSoldiersToRegion(regionIndex, count);
    }

    setOwner(regionIndex: number, player: Player): void {
        this.setRegionOwner(regionIndex, player.slotIndex);
    }

    activePlayer(): Player | undefined {
        return this.getCurrentPlayer();
    }

    totalSoldiers(player: Player): number {
        let total = 0;
        for (const [regionIndex, owner] of Object.entries(this.state.ownersByRegion)) {
            if (owner === player.slotIndex) {
                total += this.soldierCount(parseInt(regionIndex));
            }
        }
        return total;
    }

    templesForPlayer(player: Player): Temple[] {
        const temples: Temple[] = [];
        for (const [regionIndex, temple] of Object.entries(this.state.templesByRegion)) {
            const regionIdx = parseInt(regionIndex);
            if (this.state.ownersByRegion[regionIdx] === player.slotIndex && temple) {
                temples.push(temple);
            }
        }
        return temples;
    }

    income(player: Player): number {
        let baseIncome = 0;
        let waterBonus = 0;
        const temples = this.templesForPlayer(player);
        for (const temple of temples) {
            baseIncome += GAME_CONSTANTS.TEMPLE_INCOME_BASE;
            if (temple.upgradeIndex === TEMPLE_UPGRADES_BY_NAME.WATER.index && temple.level !== undefined) {
                const bonusPercent = TEMPLE_UPGRADES_BY_NAME.WATER.level[temple.level] || 0;
                waterBonus += (GAME_CONSTANTS.TEMPLE_INCOME_BASE * bonusPercent) / 100;
            }
        }
        return Math.floor(baseIncome + waterBonus);
    }

    soldierCost(): number {
        const numBought = this.state.numBoughtSoldiers || 0;
        const costArray = TEMPLE_UPGRADES_BY_NAME.SOLDIER.cost;
        return costArray[numBought] ?? 8 + numBought;
    }

    regionHasActiveArmy(player: Player, region: Region): boolean {
        if (!this.isOwnedBy(region.index, player)) return false;
        return this.soldierCount(region.index) > 0;
    }

    rawUpgradeLevel(player: Player, upgrade: { index: number }): number {
        const temples = this.templesForPlayer(player);
        for (const temple of temples) {
            if (temple.upgradeIndex === upgrade.index) {
                return temple.level || 0;
            }
        }
        return 0;
    }
}
