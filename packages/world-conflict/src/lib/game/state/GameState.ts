import type { Player, Region, GameStateData, Soldier, Temple } from '#lib/game/entities/gameTypes.js';
import { GameStateInitializer } from '#lib/game/state/GameStateInitializer.js';
import { GameStateValidator, MoveValidator, TempleValidator } from '#lib/game/validation/index.js';
import type { ValidationResult, MoveValidationResult } from '#lib/game/validation/validation.js';
import { Regions } from '#lib/game/entities/Regions.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { GameStateAccessors } from '#lib/game/state/GameStateAccessors.js';

// Re-export types for convenience
export type { Player, Region, GameStateData, Soldier, Temple };

export class GameState {
    public state: GameStateData;
    public rng: RandomNumberGenerator;
    private accessors: GameStateAccessors;

    constructor(data: GameStateData) {
        this.state = { ...data };

        if (!this.state.players) this.state.players = [];
        if (!this.state.regions) this.state.regions = [];
        if (!this.state.ownersByRegion) this.state.ownersByRegion = {};
        if (!this.state.templesByRegion) this.state.templesByRegion = {};
        if (!this.state.soldiersByRegion) this.state.soldiersByRegion = {};
        if (!this.state.faithByPlayer) this.state.faithByPlayer = {};
        if (!this.state.conqueredRegions) this.state.conqueredRegions = [];
        if (!this.state.eliminatedPlayers) this.state.eliminatedPlayers = [];
        if (this.state.actionSeq === undefined) this.state.actionSeq = 0;

        if (this.state.rngSeed && this.state.rngState) {
            this.rng = new RandomNumberGenerator(this.state.rngSeed, this.state.rngState);
        } else if (this.state.rngSeed) {
            this.rng = new RandomNumberGenerator(this.state.rngSeed);
        } else {
            this.state.rngSeed = `default-${Date.now()}`;
            this.rng = new RandomNumberGenerator(this.state.rngSeed);
        }

        this.accessors = new GameStateAccessors(this.state);
    }

    static createInitialState(
        gameId: string,
        players: Player[],
        regionData: Region[],
        maxTurns?: number,
        moveTimeLimit?: number,
        aiDifficulty?: string,
        seed?: string
    ): GameState {
        const regions =
            regionData?.length > 0
                ? Regions.fromJSON(regionData).getAll()
                : Regions.createBasic(Math.max(players.length * 3, 12), seed).getAll();
        const initializer = new GameStateInitializer();
        const initialStateData = initializer.createInitialStateData(
            gameId,
            players,
            regions,
            maxTurns,
            moveTimeLimit,
            aiDifficulty,
            seed
        );
        return new GameState(initialStateData);
    }

    static fromJSON(data: GameStateData | unknown): GameState {
        return new GameState(data as GameStateData);
    }

    validate(): ValidationResult {
        return GameStateValidator.validate(this.state);
    }

    validateMove(fromRegion: number, toRegion: number, soldierCount: number): MoveValidationResult {
        return MoveValidator.validateMove(this.state, fromRegion, toRegion, soldierCount);
    }

    validateTempleOperation(regionIndex: number, operationType: 'build' | 'upgrade'): MoveValidationResult {
        return TempleValidator.validateTempleOperation(this.state, regionIndex, operationType);
    }

    get turnNumber(): number {
        return this.accessors.turnNumber;
    }
    set turnNumber(value: number) {
        this.accessors.turnNumber = value;
    }

    get currentPlayerSlot(): number {
        return this.accessors.currentPlayerSlot;
    }
    set currentPlayerSlot(value: number) {
        this.accessors.currentPlayerSlot = value;
    }

    get numBoughtSoldiers(): number {
        return this.accessors.numBoughtSoldiers;
    }
    set numBoughtSoldiers(value: number) {
        this.accessors.numBoughtSoldiers = value;
    }

    get conqueredRegions(): number[] {
        return this.accessors.conqueredRegions;
    }
    set conqueredRegions(value: number[]) {
        this.accessors.conqueredRegions = value;
    }

    get movesRemaining(): number {
        return this.accessors.movesRemaining;
    }
    set movesRemaining(value: number) {
        this.accessors.movesRemaining = value;
    }

    get gameId(): string {
        return this.accessors.gameId;
    }
    get id(): number {
        return this.accessors.id;
    }
    get players(): Player[] {
        return this.accessors.players;
    }
    get regions(): Region[] {
        return this.accessors.regions;
    }
    get ownersByRegion(): Record<number, number> {
        return this.accessors.ownersByRegion;
    }
    get templesByRegion(): Record<number, Temple> {
        return this.accessors.templesByRegion;
    }
    get soldiersByRegion(): Record<number, Soldier[]> {
        return this.accessors.soldiersByRegion;
    }
    get faithByPlayer(): Record<number, number> {
        return this.accessors.faithByPlayer;
    }
    get floatingText(): { x: number; y: number; text: string; color: string; duration: number }[] | undefined {
        return this.accessors.floatingText;
    }

    get maxTurns(): number {
        return this.accessors.maxTurns;
    }
    get moveTimeLimit(): number | undefined {
        return this.accessors.moveTimeLimit;
    }

    get endResult(): Player | 'DRAWN_GAME' | null | undefined {
        return this.accessors.endResult;
    }
    set endResult(value: Player | 'DRAWN_GAME' | null | undefined) {
        this.accessors.endResult = value;
    }

    getCurrentPlayer(): Player | undefined {
        return this.accessors.getCurrentPlayer();
    }

    getPlayerBySlotIndex(slotIndex: number): Player | undefined {
        return this.accessors.getPlayerBySlotIndex(slotIndex);
    }

    getRegionOwner(regionIndex: number): number | undefined {
        return this.accessors.getRegionOwner(regionIndex);
    }

    setRegionOwner(regionIndex: number, playerSlotIndex: number): void {
        this.accessors.setRegionOwner(regionIndex, playerSlotIndex);
    }

    clearRegionOwner(regionIndex: number): void {
        this.accessors.clearRegionOwner(regionIndex);
    }

    isRegionOwnedByPlayer(regionIndex: number, playerSlotIndex: number): boolean {
        return this.accessors.isRegionOwnedByPlayer(regionIndex, playerSlotIndex);
    }

    isOwnedBy(regionIndex: number, player: Player): boolean {
        return this.accessors.isOwnedBy(regionIndex, player);
    }

    owner(regionIndex: number): number | undefined {
        return this.accessors.owner(regionIndex);
    }

    getRegionsOwnedByPlayer(playerSlotIndex: number): Region[] {
        return this.accessors.getRegionsOwnedByPlayer(playerSlotIndex);
    }

    getSoldiersInRegion(regionIndex: number): Soldier[] {
        return this.accessors.getSoldiersInRegion(regionIndex);
    }

    soldiersAtRegion(regionIndex: number): Soldier[] {
        return this.accessors.soldiersAtRegion(regionIndex);
    }

    soldierCount(regionIndex: number): number {
        return this.accessors.soldierCount(regionIndex);
    }

    setSoldiersInRegion(regionIndex: number, soldiers: Soldier[]): void {
        this.accessors.setSoldiersInRegion(regionIndex, soldiers);
    }

    addSoldiersToRegion(regionIndex: number, count: number): void {
        this.accessors.addSoldiersToRegion(regionIndex, count);
    }

    removeSoldiersFromRegion(regionIndex: number, count: number): Soldier[] {
        return this.accessors.removeSoldiersFromRegion(regionIndex, count);
    }

    getTemple(regionIndex: number): Temple | undefined {
        return this.accessors.getTemple(regionIndex);
    }

    hasTemple(regionIndex: number): boolean {
        return this.accessors.hasTemple(regionIndex);
    }

    setTemple(regionIndex: number, temple: Temple): void {
        this.accessors.setTemple(regionIndex, temple);
    }

    upgradeTemple(regionIndex: number): boolean {
        return this.accessors.upgradeTemple(regionIndex);
    }

    getTempleUpgradeCount(upgradeType: { index: number }): number {
        return this.accessors.getTempleUpgradeCount(upgradeType);
    }

    getPlayerFaith(playerSlotIndex: number): number {
        return this.accessors.getPlayerFaith(playerSlotIndex);
    }

    setPlayerFaith(playerSlotIndex: number, amount: number): void {
        this.accessors.setPlayerFaith(playerSlotIndex, amount);
    }

    addPlayerFaith(playerSlotIndex: number, amount: number): void {
        this.accessors.addPlayerFaith(playerSlotIndex, amount);
    }

    subtractPlayerFaith(playerSlotIndex: number, amount: number): boolean {
        return this.accessors.subtractPlayerFaith(playerSlotIndex, amount);
    }

    advanceTurn(): void {
        this.accessors.advanceTurn();
    }

    resetMovesRemaining(): void {
        this.accessors.resetMovesRemaining();
    }

    isGameComplete(): boolean {
        return this.accessors.isGameComplete();
    }

    determineWinner(): Player | 'DRAWN_GAME' | null {
        return this.accessors.determineWinner();
    }

    regionCount(player: Player): number {
        return this.accessors.regionCount(player);
    }

    upgradeLevel(playerSlotIndex: number | undefined, upgradeName: string): number {
        return this.accessors.upgradeLevel(playerSlotIndex, upgradeName);
    }

    addSoldiers(regionIndex: number, count: number): void {
        this.accessors.addSoldiers(regionIndex, count);
    }

    setOwner(regionIndex: number, player: Player): void {
        this.accessors.setOwner(regionIndex, player);
    }

    copy(): GameState {
        return this.clone();
    }

    activePlayer(): Player | undefined {
        return this.accessors.activePlayer();
    }

    totalSoldiers(player: Player): number {
        return this.accessors.totalSoldiers(player);
    }

    templesForPlayer(player: Player): Temple[] {
        return this.accessors.templesForPlayer(player);
    }

    income(player: Player): number {
        return this.accessors.income(player);
    }

    soldierCost(): number {
        return this.accessors.soldierCost();
    }

    regionHasActiveArmy(player: Player, region: Region): boolean {
        return this.accessors.regionHasActiveArmy(player, region);
    }

    rawUpgradeLevel(player: Player, upgrade: { index: number }): number {
        return this.accessors.rawUpgradeLevel(player, upgrade);
    }

    toJSON(): GameStateData {
        const templesByRegionCopy: Record<number, Temple> = {};
        for (const [key, temple] of Object.entries(this.state.templesByRegion)) {
            templesByRegionCopy[Number(key)] = { ...temple };
        }
        const soldiersByRegionCopy: Record<number, Soldier[]> = {};
        for (const [key, soldiers] of Object.entries(this.state.soldiersByRegion)) {
            soldiersByRegionCopy[Number(key)] = soldiers ? soldiers.map(s => ({ ...s })) : [];
        }
        const rngState = this.rng.getState();
        return {
            ...this.state,
            players: [...this.state.players],
            regions: [...this.state.regions],
            faithByPlayer: { ...this.state.faithByPlayer },
            ownersByRegion: { ...this.state.ownersByRegion },
            templesByRegion: templesByRegionCopy,
            soldiersByRegion: soldiersByRegionCopy,
            floatingText: this.state.floatingText ? [...this.state.floatingText] : undefined,
            conqueredRegions: this.state.conqueredRegions ? [...this.state.conqueredRegions] : undefined,
            eliminatedPlayers: this.state.eliminatedPlayers ? [...this.state.eliminatedPlayers] : undefined,
            actionSeq: this.state.actionSeq ?? 0,
            rngSeed: rngState.seed,
            rngState: rngState.state
        };
    }

    clone(): GameState {
        return new GameState(this.toJSON());
    }
}
