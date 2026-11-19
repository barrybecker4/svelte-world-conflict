<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import type { Region, GameStateData, Soldier } from '#lib/game/entities/gameTypes.js';
    import { smokeStore } from '#lib/client/stores/smokeStore.js';
    import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';

    export let x: number;
    export let y: number;
    export let hasTemple: boolean = false;
    export let gameState: GameStateData | null = null;
    export let regions: Region[] = [];
    export let region: Region;
    let hiddenSoldierIds = new Set<number>(); // Track soldiers hidden during battle animation
    let isBattleInProgress = false; // Track if we're currently processing battle casualties
    let battleEndTimer: number | null = null; // Timer to clear battle state after animation
    let soldierIdsWhenHidden = ''; // regionSoldierIds snapshot taken when casualties were hidden

    // Get soldiers for this region
    $: allSoldiers = getSoldiersToRender(gameState, region.index);

    // For display purposes, use visible count (excluding hidden soldiers during battle)
    $: visibleCount = allSoldiers.filter(s => !hiddenSoldierIds.has(s.i)).length;
    $: actualSoldierCount = visibleCount;
    $: showIndividualArmies = actualSoldierCount > 0 && actualSoldierCount <= GAME_CONSTANTS.MAX_INDIVIDUAL_ARMIES;
    $: showCountBadge = actualSoldierCount > GAME_CONSTANTS.MAX_INDIVIDUAL_ARMIES;
    $: templeOffset = hasTemple ? GAME_CONSTANTS.TEMPLE_ARMY_OFFSET_Y : 0;

    // Get soldiers that should be rendered at this region
    // IMPORTANT: Soldiers with attackedRegion or movingToRegion stay rendered at their
    // SOURCE region during animation, even if they're positioned elsewhere visually
    function getSoldiersToRender(state: GameStateData | null, regionIndex: number): Soldier[] {
        if (!state?.soldiersByRegion) return [];

        const soldiersAtRegion = state.soldiersByRegion[regionIndex] || [];

        // Never drop soldiers here: the count shown must match game state (the move dialog
        // uses soldiersByRegion[...].length). Duplicate IDs (legacy games, see
        // nextSoldierIdForState) get unique render keys in soldierRenderKeys instead.
        return soldiersAtRegion;
    }

    /** Unique keyed-each keys even if two soldiers share an ID (first keeps the plain ID). */
    function soldierRenderKeys(positions: { soldier: Soldier }[]): string[] {
        const seen = new Map<number, number>();
        return positions.map(({ soldier }) => {
            const n = seen.get(soldier.i) ?? 0;
            seen.set(soldier.i, n + 1);
            return n === 0 ? String(soldier.i) : `${soldier.i}#${n}`;
        });
    }

    interface SoldierPosition {
        soldier: Soldier;
        x: number;
        y: number;
        isAttacking: boolean;
    }

    // Visible soldiers only (excludes hidden during battle animation)
    $: visibleSoldiers = allSoldiers.filter(s => !hiddenSoldierIds.has(s.i));

    // Positions for ALL soldiers (used for battle casualty smoke placement)
    $: soldierPositions = calculateSoldierPositions(allSoldiers, region, regions);

    // Layout from visible soldiers only so dots cluster correctly when hidden set is wrong
    $: visibleSoldierPositions = calculateSoldierPositions(visibleSoldiers, region, regions);
    $: visibleSoldierKeys = soldierRenderKeys(visibleSoldierPositions);

    function positionForSoldierMovingToTarget(
        soldier: Soldier,
        regionData: Region,
        allRegions: Region[],
        soldiersMovingToTarget: Map<number, Soldier[]>
    ): SoldierPosition | null {
        const movingTo = soldier.movingToRegion;
        if (movingTo === undefined || movingTo === regionData.index) return null;
        const targetRegion = allRegions.find(r => r.index === movingTo);
        if (!targetRegion) return null;
        const targetSoldierCount = gameState?.soldiersByRegion?.[movingTo]?.length || 0;
        const movingToThisTarget = soldiersMovingToTarget.get(movingTo) || [];
        const indexInMovingGroup = movingToThisTarget.indexOf(soldier);
        const finalIndex = targetSoldierCount + indexInMovingGroup;
        const finalTotal = targetSoldierCount + movingToThisTarget.length;
        const targetPos = calculateSoldierBasePosition(finalIndex, finalTotal, targetRegion, targetRegion.hasTemple);
        return { soldier, x: targetPos.x, y: targetPos.y, isAttacking: false };
    }

    function positionForSoldierStaying(
        soldier: Soldier,
        index: number,
        totalSoldiers: number,
        regionData: Region,
        allRegions: Region[]
    ): SoldierPosition {
        const basePos = calculateSoldierBasePosition(index, totalSoldiers, regionData);
        if (soldier.attackedRegion !== undefined && soldier.attackedRegion !== regionData.index) {
            const targetRegion = allRegions.find(r => r.index === soldier.attackedRegion);
            if (targetRegion) {
                return {
                    soldier,
                    x: (basePos.x + targetRegion.x) / 2,
                    y: (basePos.y + targetRegion.y) / 2,
                    isAttacking: true
                };
            }
        }
        return { soldier, x: basePos.x, y: basePos.y, isAttacking: false };
    }

    function calculateSoldierPositions(
        soldiersList: Soldier[],
        regionData: Region,
        allRegions: Region[]
    ): SoldierPosition[] {
        if (!soldiersList.length) return [];
        const soldiersMovingToTarget = new Map<number, Soldier[]>();
        soldiersList.forEach(s => {
            const dest = s.movingToRegion;
            if (dest !== undefined && dest !== regionData.index) {
                if (!soldiersMovingToTarget.has(dest)) soldiersMovingToTarget.set(dest, []);
                soldiersMovingToTarget.get(dest)!.push(s);
            }
        });
        const positions: SoldierPosition[] = [];
        const totalSoldiers = soldiersList.length;
        soldiersList.forEach((soldier, index) => {
            const movingPos = positionForSoldierMovingToTarget(soldier, regionData, allRegions, soldiersMovingToTarget);
            if (movingPos) {
                positions.push(movingPos);
                return;
            }
            positions.push(positionForSoldierStaying(soldier, index, totalSoldiers, regionData, allRegions));
        });
        return positions;
    }

    function calculateSoldierBasePosition(
        index: number,
        totalSoldiers: number,
        regionData: Region,
        hasTempleAtRegion?: boolean
    ): { x: number; y: number } {
        const row = Math.floor(index / GAME_CONSTANTS.ARMIES_PER_ROW);
        const col = index % GAME_CONSTANTS.ARMIES_PER_ROW;
        const offsetX =
            (col - (Math.min(totalSoldiers, GAME_CONSTANTS.ARMIES_PER_ROW) - 1) / 2) * GAME_CONSTANTS.ARMY_OFFSET_X;

        // Use provided temple status, or default to current region's temple status
        const regionTempleOffset =
            hasTempleAtRegion !== undefined
                ? hasTempleAtRegion
                    ? GAME_CONSTANTS.TEMPLE_ARMY_OFFSET_Y
                    : 0
                : templeOffset;

        const offsetY = row * GAME_CONSTANTS.ARMY_OFFSET_Y + regionTempleOffset;

        return {
            x: regionData.x + offsetX,
            y: regionData.y + offsetY
        };
    }

    function spawnSmokeAt(x: number, y: number, _isAttacker: boolean = false) {
        smokeStore.spawnAt(x, y);
    }

    function getAttackerCasualtyUpdates(
        regionIndex: number,
        sourceRegion: number,
        targetRegion: number,
        attackerCasualties: number,
        positions: SoldierPosition[],
        hidden: Set<number>
    ): { idsToHide: number[]; smokeAt: { x: number; y: number; isAttacker: boolean }[] } {
        if (sourceRegion !== regionIndex || attackerCasualties <= 0) return { idsToHide: [], smokeAt: [] };
        const attacking = positions.filter(p => !hidden.has(p.soldier.i) && p.soldier.attackedRegion === targetRegion);
        const idsToHide: number[] = [];
        const smokeAt: { x: number; y: number; isAttacker: boolean }[] = [];
        for (let i = 0; i < attackerCasualties && i < attacking.length; i++) {
            const c = attacking[attacking.length - 1 - i];
            idsToHide.push(c.soldier.i);
            smokeAt.push({ x: c.x, y: c.y, isAttacker: true });
        }
        return { idsToHide, smokeAt };
    }

    function getDefenderCasualtyUpdates(
        regionIndex: number,
        targetRegion: number,
        defenderCasualties: number,
        positions: SoldierPosition[],
        hidden: Set<number>
    ): { idsToHide: number[]; smokeAt: { x: number; y: number; isAttacker: boolean }[] } {
        if (targetRegion !== regionIndex || defenderCasualties <= 0) return { idsToHide: [], smokeAt: [] };
        const visible = positions.filter(p => !hidden.has(p.soldier.i));
        const idsToHide: number[] = [];
        const smokeAt: { x: number; y: number; isAttacker: boolean }[] = [];
        for (let i = 0; i < defenderCasualties && i < visible.length; i++) {
            const c = visible[visible.length - 1 - i];
            idsToHide.push(c.soldier.i);
            smokeAt.push({ x: c.x, y: c.y, isAttacker: false });
        }
        return { idsToHide, smokeAt };
    }

    function handleBattleCasualties(event: CustomEvent) {
        const { sourceRegion, targetRegion, attackerCasualties, defenderCasualties } = event.detail;
        if (sourceRegion !== region.index && targetRegion !== region.index) return;

        isBattleInProgress = true;
        if (battleEndTimer !== null) clearTimeout(battleEndTimer);
        battleEndTimer = setTimeout(() => {
            isBattleInProgress = false;
            battleEndTimer = null;
        }, GAME_CONSTANTS.BATTLE_END_WAIT_MS) as unknown as number;

        let newHidden = new Set(hiddenSoldierIds);
        const attacker = getAttackerCasualtyUpdates(
            region.index,
            sourceRegion,
            targetRegion,
            attackerCasualties,
            soldierPositions,
            hiddenSoldierIds
        );
        attacker.idsToHide.forEach(id => newHidden.add(id));
        attacker.smokeAt.forEach(({ x, y, isAttacker }) => spawnSmokeAt(x, y, isAttacker));

        newHidden = new Set(newHidden);
        const defender = getDefenderCasualtyUpdates(
            region.index,
            targetRegion,
            defenderCasualties,
            soldierPositions,
            newHidden
        );
        defender.idsToHide.forEach(id => newHidden.add(id));
        defender.smokeAt.forEach(({ x, y }) => spawnSmokeAt(x, y));

        hiddenSoldierIds = newHidden;
        soldierIdsWhenHidden = regionSoldierIds;
    }

    onMount(() => {
        if (typeof window !== 'undefined') {
            window.addEventListener('battleCasualties', handleBattleCasualties as EventListener);
        }
    });

    onDestroy(() => {
        if (typeof window !== 'undefined') {
            window.removeEventListener('battleCasualties', handleBattleCasualties as EventListener);
        }

        // Clear battle end timer
        if (battleEndTimer !== null) {
            clearTimeout(battleEndTimer);
        }

        // Clear hidden soldiers when component unmounts
        hiddenSoldierIds.clear();
    });

    // Clear hidden soldiers when battle ends and state updates.
    // Depend on regionSoldierIds so we re-run when server state updates (e.g. removes casualties).
    $: regionSoldierIds = gameState?.soldiersByRegion?.[region.index]?.map(s => s.i).join(',') ?? '';
    $: if (gameState && regionSoldierIds !== undefined && hiddenSoldierIds.size > 0 && !isBattleInProgress) {
        const soldiersWithAttackedRegion = allSoldiers.filter(s => s.attackedRegion !== undefined);
        const idsInRegion = new Set(allSoldiers.map(s => s.i));

        // Always remove hidden IDs that are no longer in this region (e.g. casualties applied by server)
        const stillInRegion = Array.from(hiddenSoldierIds).filter(id => idsInRegion.has(id));
        if (stillInRegion.length < hiddenSoldierIds.size) {
            hiddenSoldierIds = new Set(stillInRegion);
        }

        // Full clear when no attacking soldiers and no hidden soldiers remain in game state
        const hiddenStillExist = Array.from(hiddenSoldierIds).some(hiddenId => allSoldiers.some(s => s.i === hiddenId));
        const hasAnimationFlags = allSoldiers.some(
            s => s.attackedRegion !== undefined || s.movingToRegion !== undefined
        );
        if (soldiersWithAttackedRegion.length === 0 && !hiddenStillExist) {
            hiddenSoldierIds = new Set();
        } else if (!hasAnimationFlags && hiddenStillExist && regionSoldierIds !== soldierIdsWhenHidden) {
            // The battle is over and the region's soldiers changed since we hid casualties, yet some
            // hidden IDs are still present: those soldiers survived in the real state (the animation
            // guessed the wrong casualties). Unhide them, or the board under-counts this region
            // forever (e.g. shows 2 while the move dialog offers 4).
            hiddenSoldierIds = new Set();
        }
    }
</script>

<!-- Army rendering -->
{#if showCountBadge}
    <!-- Show count for large armies -->
    <circle cx={x} cy={y + templeOffset} r="10" fill="rgba(0,0,0,0.7)" stroke="#fbfbf4" stroke-width="1" />
    <text {x} y={y + templeOffset + 3} text-anchor="middle" font-size="10" font-weight="bold" fill="#fbfbf4">
        {actualSoldierCount}
    </text>
{:else if showIndividualArmies}
    <!-- Show individual army markers with smooth positioning -->
    {#each visibleSoldierPositions as { soldier, x: soldierX, y: soldierY, isAttacking }, idx (visibleSoldierKeys[idx])}
        <circle
            cx={soldierX}
            cy={soldierY}
            r="2.5"
            fill="#fbfbf4"
            stroke={isAttacking ? '#ff0000' : '#333'}
            stroke-width={isAttacking ? '0.5' : '0.3'}
            style="transition: cx 0.6s ease-in-out, cy 0.6s ease-in-out, stroke 0.3s ease-in-out;"
        />
    {/each}
{/if}

<style>
    /* Army count styling */
    text {
        font-family: 'Arial', sans-serif;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    circle {
        filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.3));
    }
</style>
