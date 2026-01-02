/**
 * Galactopoly Game State
 * Core game state management class
 */
import type {
    GalactopolyGameStateData,
    Player,
    Property,
    BoardSpace,
    Building,
    JailStatus
} from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { BOARD_LAYOUT } from '$lib/game/constants/boardLayout';
import { PROPERTIES } from '$lib/game/constants/properties';
import { moveFromPhysical, wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

export class GalactopolyGameState {
    public state: GalactopolyGameStateData;
    public rng: RandomNumberGenerator;

    constructor(data: GalactopolyGameStateData) {
        this.state = { ...data };

        // Initialize default values
        if (!this.state.players) this.state.players = [];
        if (!this.state.board) this.state.board = BOARD_LAYOUT;
        if (!this.state.properties) this.state.properties = PROPERTIES;
        if (!this.state.playerPositions) this.state.playerPositions = {};
        if (!this.state.playerCredits) this.state.playerCredits = {};
        if (!this.state.playerProperties) this.state.playerProperties = {};
        if (!this.state.mortgagedProperties) this.state.mortgagedProperties = new Set();
        if (!this.state.buildings) this.state.buildings = {};
        if (!this.state.playersInJail) this.state.playersInJail = {};
        if (!this.state.getOutOfJailCards) this.state.getOutOfJailCards = {};
        if (!this.state.eliminatedPlayers) this.state.eliminatedPlayers = [];
        if (!this.state.lotteryPool) this.state.lotteryPool = 0;
        if (!this.state.hasRolled) this.state.hasRolled = false;
        if (!this.state.doublesCount) this.state.doublesCount = 0;
        if (!this.state.canBuild) this.state.canBuild = false;
        if (!this.state.recentMovementReplays) this.state.recentMovementReplays = [];
        if (!this.state.negativeCreditsTimer) this.state.negativeCreditsTimer = {};

        // Initialize RNG
        if (this.state.rngSeed && this.state.rngState) {
            this.rng = new RandomNumberGenerator(this.state.rngSeed, this.state.rngState);
        } else if (this.state.rngSeed) {
            this.rng = new RandomNumberGenerator(this.state.rngSeed);
        } else {
            this.state.rngSeed = `galactopoly-${Date.now()}`;
            this.rng = new RandomNumberGenerator(this.state.rngSeed);
        }
    }

    /**
     * Create from JSON data
     */
    static fromJSON(data: GalactopolyGameStateData | any): GalactopolyGameState {
        // Convert Set to Array for JSON serialization
        if (data.mortgagedProperties && Array.isArray(data.mortgagedProperties)) {
            data.mortgagedProperties = new Set(data.mortgagedProperties);
        }
        return new GalactopolyGameState(data);
    }

    /**
     * Convert to JSON (for storage)
     */
    toJSON(): any {
        const json: any = { ...this.state };
        // Convert Set to Array for JSON serialization
        if (json.mortgagedProperties instanceof Set) {
            json.mortgagedProperties = Array.from(json.mortgagedProperties);
        }
        // Save RNG state - getState() returns { seed, state }, we need to save them separately
        const rngState = this.rng.getState();
        json.rngSeed = rngState.seed;
        json.rngState = rngState.state;
        return json;
    }

    /**
     * Create a copy of the game state
     */
    copy(): GalactopolyGameState {
        const json = this.toJSON();
        return GalactopolyGameState.fromJSON(json);
    }

    // ==================== ACCESSORS ====================

    get gameId(): string {
        return this.state.gameId;
    }

    get status(): string {
        return this.state.status;
    }

    get players(): Player[] {
        return [...this.state.players];
    }

    get currentPlayerSlot(): number {
        return this.state.currentPlayerSlot;
    }

    set currentPlayerSlot(value: number) {
        this.state.currentPlayerSlot = value;
    }

    get turnNumber(): number {
        return this.state.turnNumber;
    }

    set turnNumber(value: number) {
        this.state.turnNumber = value;
    }

    get endResult(): Player | 'DRAWN_GAME' | null | undefined {
        return this.state.endResult;
    }

    set endResult(value: Player | 'DRAWN_GAME' | null | undefined) {
        this.state.endResult = value;
    }

    // ==================== PLAYER MANAGEMENT ====================

    getCurrentPlayer(): Player | undefined {
        return this.state.players.find(p => p.slotIndex === this.state.currentPlayerSlot);
    }

    getPlayerBySlot(slotIndex: number): Player | undefined {
        return this.state.players.find(p => p.slotIndex === slotIndex);
    }

    isPlayerEliminated(slotIndex: number): boolean {
        return this.state.eliminatedPlayers.includes(slotIndex);
    }

    // ==================== POSITION MANAGEMENT ====================

    getPlayerPosition(slotIndex: number): number {
        return this.state.playerPositions[slotIndex] ?? 10; // Default to Hyperwarp
    }

    setPlayerPosition(slotIndex: number, position: number): void {
        this.state.playerPositions[slotIndex] = position;
    }

    movePlayer(slotIndex: number, spaces: number): number {
        const currentPos = this.getPlayerPosition(slotIndex);
        
        // Check if passed Hyperwarp (position 10) when moving clockwise
        if (wouldPassHyperwarp(currentPos, spaces)) {
            // Player passed Hyperwarp, collect Hyperwarp amount
            this.addCredits(slotIndex, this.state.settings.hyperwarpPassingAmount);
        }
        
        // Use movement order mapping to calculate new position
        const newPos = moveFromPhysical(currentPos, spaces);
        
        this.setPlayerPosition(slotIndex, newPos);
        return newPos;
    }

    // ==================== CREDIT MANAGEMENT ====================

    getPlayerCredits(slotIndex: number): number {
        return this.state.playerCredits[slotIndex] ?? 0;
    }

    addCredits(slotIndex: number, amount: number): void {
        const current = this.getPlayerCredits(slotIndex);
        this.state.playerCredits[slotIndex] = current + amount;
    }

    subtractCredits(slotIndex: number, amount: number): boolean {
        const current = this.getPlayerCredits(slotIndex);
        if (current >= amount) {
            this.state.playerCredits[slotIndex] = current - amount;
            return true;
        }
        return false;
    }

    /**
     * Force subtract credits, allowing negative values
     * Used for mandatory payments like rent and taxes
     */
    forceSubtractCredits(slotIndex: number, amount: number): void {
        const current = this.getPlayerCredits(slotIndex);
        this.state.playerCredits[slotIndex] = current - amount;
    }

    canAfford(slotIndex: number, amount: number): boolean {
        return this.getPlayerCredits(slotIndex) >= amount;
    }

    // ==================== PROPERTY MANAGEMENT ====================

    getPlayerProperties(slotIndex: number): number[] {
        return this.state.playerProperties[slotIndex] ?? [];
    }

    addProperty(slotIndex: number, propertyId: number): void {
        if (!this.state.playerProperties[slotIndex]) {
            this.state.playerProperties[slotIndex] = [];
        }
        if (!this.state.playerProperties[slotIndex].includes(propertyId)) {
            this.state.playerProperties[slotIndex].push(propertyId);
        }
    }

    removeProperty(slotIndex: number, propertyId: number): void {
        if (this.state.playerProperties[slotIndex]) {
            this.state.playerProperties[slotIndex] = this.state.playerProperties[slotIndex].filter(
                id => id !== propertyId
            );
        }
    }

    getPropertyOwner(propertyId: number): number | undefined {
        for (const [slotIndex, properties] of Object.entries(this.state.playerProperties)) {
            if (properties.includes(propertyId)) {
                return parseInt(slotIndex);
            }
        }
        return undefined;
    }

    isPropertyMortgaged(propertyId: number): boolean {
        return this.state.mortgagedProperties.has(propertyId);
    }

    mortgageProperty(propertyId: number): void {
        this.state.mortgagedProperties.add(propertyId);
    }

    unmortgageProperty(propertyId: number): void {
        this.state.mortgagedProperties.delete(propertyId);
    }

    // ==================== BUILDING MANAGEMENT ====================

    getBuildings(slotIndex: number): Building[] {
        return this.state.buildings[slotIndex] ?? [];
    }

    getBuildingCount(propertyId: number): { colonies: number; cities: number } {
        let colonies = 0;
        let cities = 0;

        for (const buildings of Object.values(this.state.buildings)) {
            for (const building of buildings) {
                if (building.propertyId === propertyId) {
                    if (building.type === 'colony') {
                        colonies += building.count;
                    } else if (building.type === 'city') {
                        cities += 1;
                    }
                }
            }
        }

        return { colonies, cities };
    }

    addBuilding(slotIndex: number, propertyId: number, type: 'colony' | 'city'): void {
        if (!this.state.buildings[slotIndex]) {
            this.state.buildings[slotIndex] = [];
        }

        const existing = this.state.buildings[slotIndex].find(b => b.propertyId === propertyId);
        if (existing) {
            if (type === 'colony') {
                existing.count = Math.min(existing.count + 1, 4);
            } else if (type === 'city') {
                // Replace colonies with city
                existing.type = 'city';
                existing.count = 1;
            }
        } else {
            this.state.buildings[slotIndex].push({
                propertyId,
                type,
                count: type === 'colony' ? 1 : 1
            });
        }
    }

    // ==================== JAIL MANAGEMENT ====================

    isPlayerInJail(slotIndex: number): boolean {
        return slotIndex in this.state.playersInJail;
    }

    getJailStatus(slotIndex: number): JailStatus | undefined {
        return this.state.playersInJail[slotIndex];
    }

    putPlayerInJail(slotIndex: number): void {
        this.state.playersInJail[slotIndex] = {
            turns: 0,
            canPay: true
        };
        this.setPlayerPosition(slotIndex, GALACTOPOLY_CONSTANTS.JAIL_POSITION);
    }

    incrementJailTurns(slotIndex: number): void {
        if (this.state.playersInJail[slotIndex]) {
            this.state.playersInJail[slotIndex].turns += 1;
        }
    }

    releaseFromJail(slotIndex: number): void {
        delete this.state.playersInJail[slotIndex];
    }

    getGetOutOfJailCards(slotIndex: number): number {
        return this.state.getOutOfJailCards[slotIndex] ?? 0;
    }

    addGetOutOfJailCard(slotIndex: number): void {
        this.state.getOutOfJailCards[slotIndex] = (this.state.getOutOfJailCards[slotIndex] ?? 0) + 1;
    }

    useGetOutOfJailCard(slotIndex: number): boolean {
        if (this.getGetOutOfJailCards(slotIndex) > 0) {
            this.state.getOutOfJailCards[slotIndex] -= 1;
            return true;
        }
        return false;
    }

    // ==================== GAME STATE CHECKS ====================

    isGameComplete(): boolean {
        return this.state.status === 'COMPLETED' || this.state.endResult !== undefined;
    }

    // ==================== UTILITY METHODS ====================

    getPropertyById(propertyId: number): Property | undefined {
        return this.state.properties.find(p => p.id === propertyId);
    }

    getBoardSpaceAtPosition(position: number): BoardSpace | undefined {
        return this.state.board.find(space => space.position === position);
    }

    // ==================== NEGATIVE CREDITS TIMER MANAGEMENT ====================

    setNegativeCreditsTimer(playerSlot: number, timestamp: number): void {
        if (!this.state.negativeCreditsTimer) {
            this.state.negativeCreditsTimer = {};
        }
        this.state.negativeCreditsTimer[playerSlot] = timestamp;
    }

    clearNegativeCreditsTimer(playerSlot: number): void {
        if (this.state.negativeCreditsTimer) {
            delete this.state.negativeCreditsTimer[playerSlot];
        }
    }

    getNegativeCreditsTimer(playerSlot: number): number | undefined {
        return this.state.negativeCreditsTimer?.[playerSlot];
    }

    shouldAutoBankrupt(playerSlot: number, timeoutMs: number): boolean {
        const timer = this.getNegativeCreditsTimer(playerSlot);
        if (!timer) return false;
        
        const elapsed = Date.now() - timer;
        return elapsed >= timeoutMs;
    }
}

