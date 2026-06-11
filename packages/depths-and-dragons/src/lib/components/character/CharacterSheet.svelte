<script lang="ts">
    import type { CharacterSheet } from '@dnd/game-core/types';
    import CharacterPortrait from './CharacterPortrait.svelte';
    import CollapsibleSection from '../shared/CollapsibleSection.svelte';
    import { abilityEntries } from '@dnd/game-core/ability/abilityLabels';
    import { formatItemLine } from '@dnd/game-core/sheet/display/formatInventory';
    import { canCastSpell, formatSpellSlotDisplay, showsSpellList } from '@dnd/game-core/spell/spellSlots';
    import SpellNameTooltip from './SpellNameTooltip.svelte';
    import FeatureNameTooltip from './FeatureNameTooltip.svelte';
    import { xpToReachLevel } from '@dnd/game-core/sheet/progression/xpProgress';
    import {
        characterSubtitle,
        nonCommonLanguages,
        showFeaturesSection,
        type SheetHpStatus,
        sheetHpStatus,
        cantrips,
        leveledSpells
    } from '@dnd/game-core/sheet/display/sheetDisplay';

    interface Props {
        sheet: CharacterSheet;
        emphasized?: boolean;
        fixedWidth?: boolean;
    }

    let { sheet, emphasized = false, fixedWidth = false }: Props = $props();

    const abilities = $derived(abilityEntries(sheet.abilities));
    const subtitle = $derived(characterSubtitle(sheet));
    const languages = $derived(nonCommonLanguages(sheet));
    const cantripSpells = $derived(cantrips(sheet));
    const leveled = $derived(leveledSpells(sheet));
    const showSpells = $derived(showsSpellList(sheet));
    const showFeatures = $derived(showFeaturesSection(sheet));
    const hpStatus = $derived(sheetHpStatus(sheet));

    const hpCurrent = $derived(sheet.hp.current);
    const hpMax = $derived(sheet.hp.max);
    const hpPct = $derived(hpMax > 0 ? Math.max(0, Math.min(100, (hpCurrent / hpMax) * 100)) : 0);

    const xpCurrent = $derived(sheet.xp ?? 0);
    const xpNext = $derived(xpToReachLevel(sheet.level));
    const xpBase = $derived(xpNext !== null ? xpToReachLevel(sheet.level - 1) ?? 0 : 0);
    const xpPct = $derived(
        xpNext !== null && xpNext > xpBase
            ? Math.max(0, Math.min(100, ((xpCurrent - xpBase) / (xpNext - xpBase)) * 100))
            : 100
    );

    const ac = $derived(sheet.ac);
    const acPct = $derived(Math.max(0, Math.min(100, ((ac - 10) / 15) * 100)));

    function abilityMod(score: number): string {
        const mod = Math.floor((score - 10) / 2);
        if (mod > 0) return `(+${mod})`;
        if (mod < 0) return `(−${Math.abs(mod)})`;
        return '(+0)';
    }

    function modClass(score: number): string {
        const mod = Math.floor((score - 10) / 2);
        if (mod > 0) return 'mod-pos';
        if (mod < 0) return 'mod-neg';
        return 'mod-zero';
    }

    function hpStatusClass(status: SheetHpStatus): string {
        switch (status) {
            case 'Wounded': return 'text-amber-400/90';
            case 'Critically Wounded': return 'text-orange-400/90';
            case 'Unconscious': return 'text-orange-400';
            case 'Dead': return 'text-red-400/80';
        }
    }
</script>

<div
    class="sheet-card {emphasized ? 'sheet-emphasized' : ''} {fixedWidth ? 'sheet-fixed-width' : ''}"
    style:padding="0.65rem 0.75rem"
>
    <!-- Header row: portrait + name/subtitle + level badge -->
    <div class="sheet-header">
        <CharacterPortrait
            race={sheet.race}
            charClass={sheet.class}
            gender={sheet.gender ?? 'Male'}
            characterName={sheet.name}
            size={32}
        />
        <div class="sheet-identity">
            <span class="sheet-name">
                {sheet.name}
                {#if hpStatus}
                    <span class="hp-status {hpStatusClass(hpStatus)}"> · {hpStatus}</span>
                {/if}
            </span>
            <span class="sheet-subtitle">{subtitle}</span>
        </div>
        <div class="level-badge">
            <span class="level-label">LVL</span>
            <span class="level-value">{sheet.level}</span>
        </div>
    </div>

    <!-- Inline stat bars: HP, XP, AC -->
    <div class="stat-bars">
        <div class="stat-row">
            <span class="stat-name hp-name">HP</span>
            <div class="bar-track">
                <div class="bar-fill hp-fill" style:width="{hpPct}%" style:transition="width 0.3s ease"></div>
            </div>
            <span class="stat-value hp-value">{hpCurrent}<span class="stat-denom">/{hpMax}</span></span>
        </div>
        <div class="stat-row">
            <span class="stat-name xp-name">XP</span>
            <div class="bar-track">
                <div class="bar-fill xp-fill" style:width="{xpPct}%" style:transition="width 0.3s ease"></div>
            </div>
            <span class="stat-value xp-value">{xpCurrent}</span>
        </div>
        <div class="stat-row">
            <span class="stat-name ac-name">AC</span>
            <div class="bar-track">
                <div class="bar-fill ac-fill" style:width="{acPct}%" style:transition="width 0.3s ease"></div>
            </div>
            <span class="stat-value ac-value">{ac}</span>
        </div>
    </div>

    <!-- Compact abilities 3-col grid -->
    <div class="abilities-grid">
        {#each abilities as { key, label, score } (key)}
            <div class="ability-cell">
                <span class="ability-abbr">{label.slice(0, 3).toUpperCase()}</span>
                <span class="ability-score">{score}</span>
                <span class="ability-mod {modClass(score)}">{abilityMod(score)}</span>
            </div>
        {/each}
    </div>

    <!-- Money row -->
    {#if (sheet.gold ?? 0) > 0 || (sheet.silver ?? 0) > 0}
        <div class="money-row">
            <span class="coin-icon" aria-hidden="true">⬡</span>
            <span class="gold-value">{sheet.gold ?? 0}gp</span>
            {#if (sheet.silver ?? 0) > 0}
                <span class="money-sep">·</span>
                <span class="silver-value">{sheet.silver}sp</span>
            {/if}
        </div>
    {/if}

    <!-- Gear -->
    {#if sheet.inventory.length}
        <CollapsibleSection title="Gear">
            <ul class="item-list">
                {#each sheet.inventory as item (item.id)}
                    <li class="item-row">
                        <span class="item-dot"></span>
                        {formatItemLine(item)}
                    </li>
                {/each}
            </ul>
        </CollapsibleSection>
    {/if}

    <!-- Spells -->
    {#if showSpells}
        <CollapsibleSection title="Spells">
            {#if Object.keys(sheet.spellSlots?.byLevel ?? {}).length}
                <p class="spell-slots-line">
                    Slots:
                    {#each Object.entries(sheet.spellSlots.byLevel) as [lvl, slot]}
                        <span class="slot-entry" title="{slot.used} used of {slot.max}">
                            {formatSpellSlotDisplay(lvl, slot)}
                        </span>
                    {/each}
                </p>
            {/if}
            {#if cantripSpells.length}
                <p class="spell-group-label">Cantrips</p>
                <ul class="item-list">
                    {#each cantripSpells as spell (spell.id)}
                        <li class="item-row">
                            <span class="item-dot"></span>
                            <SpellNameTooltip {spell} />
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if leveled.length}
                <p class="spell-group-label">Leveled</p>
                <ul class="item-list">
                    {#each leveled as spell (spell.id)}
                        <li class="item-row {canCastSpell(sheet, spell) ? '' : 'item-spent'}">
                            <span class="item-dot"></span>
                            <SpellNameTooltip {spell} />
                            <span class="spell-level-tag"> (L{spell.level})</span>
                        </li>
                    {/each}
                </ul>
            {/if}
        </CollapsibleSection>
    {/if}

    <!-- Features -->
    {#if showFeatures}
        <CollapsibleSection title="Features">
            {#if sheet.features?.length}
                <ul class="item-list">
                    {#each sheet.features as feat}
                        <li class="item-row">
                            <span class="item-dot"></span>
                            <FeatureNameTooltip name={feat} />
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if languages.length}
                <p class="spell-group-label">Languages</p>
                <ul class="item-list">
                    {#each languages as lang}
                        <li class="item-row">
                            <span class="item-dot"></span>
                            <FeatureNameTooltip name={lang} />
                        </li>
                    {/each}
                </ul>
            {/if}
        </CollapsibleSection>
    {/if}

    {#if sheet.conditions.length}
        <p class="conditions-line">Conditions: {sheet.conditions.join(', ')}</p>
    {/if}
    {#if sheet.notes}
        <p class="notes-line">{sheet.notes}</p>
    {/if}
</div>

<style>
    .sheet-card {
        background: rgba(255, 255, 255, 0.02);
        border: 1px solid rgba(59, 130, 246, 0.16);
        border-radius: 8px;
        box-sizing: border-box;
    }

    .sheet-emphasized {
        border-color: rgba(124, 58, 237, 0.2);
    }

    .sheet-fixed-width {
        width: 280px;
        max-width: 280px;
    }

    /* Header */
    .sheet-header {
        display: flex;
        align-items: flex-start;
        gap: 0.6rem;
        margin-bottom: 0.6rem;
    }

    .sheet-identity {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.1rem;
    }

    .sheet-name {
        font-size: 0.88rem;
        font-weight: 700;
        color: #f8fafc;
        line-height: 1.1;
    }

    .hp-status {
        font-size: 0.75rem;
        font-weight: 400;
    }

    .sheet-subtitle {
        font-size: 0.6rem;
        color: #475569;
        margin-top: 0.1rem;
    }

    .level-badge {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0;
    }

    .level-label {
        font-size: 0.52rem;
        color: #475569;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .level-value {
        font-size: 1rem;
        font-weight: 800;
        color: #f8fafc;
    }

    /* Stat bars */
    .stat-bars {
        display: flex;
        flex-direction: column;
        gap: 0;
        margin-bottom: 0.5rem;
    }

    .stat-row {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        margin-bottom: 0.32rem;
    }

    .stat-name {
        font-size: 0.56rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        width: 20px;
        flex-shrink: 0;
    }

    .hp-name { color: #166534; }
    .xp-name { color: #92400e; }
    .ac-name { color: #1e40af; }

    .bar-track {
        flex: 1;
        height: 4px;
        background: rgba(255, 255, 255, 0.07);
        border-radius: 2px;
        overflow: hidden;
    }

    .bar-fill {
        height: 100%;
        border-radius: 2px;
    }

    .hp-fill { background: linear-gradient(90deg, #22c55e, #16a34a); }
    .xp-fill { background: linear-gradient(90deg, #f59e0b, #d97706); }
    .ac-fill { background: linear-gradient(90deg, #3b82f6, #2563eb); }

    .stat-value {
        font-size: 0.65rem;
        font-weight: 700;
        text-align: right;
        width: 44px;
        flex-shrink: 0;
    }

    .stat-denom {
        font-size: 0.55rem;
        font-weight: 400;
    }

    .hp-value { color: #4ade80; }
    .hp-value .stat-denom { color: #166534; }
    .xp-value { color: #fbbf24; }
    .ac-value { color: #60a5fa; }

    /* Abilities */
    .abilities-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 0.18rem 0;
        margin-bottom: 0.5rem;
    }

    .ability-cell {
        display: flex;
        align-items: baseline;
        gap: 0.22rem;
    }

    .ability-abbr {
        font-size: 0.54rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #334155;
        width: 22px;
        flex-shrink: 0;
    }

    .ability-score {
        font-size: 0.68rem;
        font-weight: 700;
        color: #e2e8f0;
    }

    .ability-mod {
        font-size: 0.58rem;
    }

    .mod-pos { color: #4ade80; }
    .mod-neg { color: #f87171; }
    .mod-zero { color: #475569; }

    /* Money */
    .money-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.32rem 0.4rem;
        background: rgba(251, 191, 36, 0.04);
        border: 1px solid rgba(251, 191, 36, 0.1);
        border-radius: 5px;
        margin-bottom: 0.45rem;
    }

    .coin-icon {
        color: rgba(251, 191, 36, 0.45);
        font-size: 0.68rem;
    }

    .gold-value {
        font-size: 0.75rem;
        font-weight: 700;
        color: #fbbf24;
    }

    .money-sep {
        color: #334155;
        font-size: 0.65rem;
    }

    .silver-value {
        font-size: 0.72rem;
        font-weight: 600;
        color: #94a3b8;
    }

    /* Lists */
    .item-list {
        list-style: none;
        padding: 0;
        margin: 0;
    }

    .item-row {
        display: flex;
        align-items: center;
        gap: 0.3rem;
        font-size: 0.7rem;
        color: #475569;
        padding: 0.18rem 0.3rem;
    }

    .item-dot {
        width: 3px;
        height: 3px;
        background: #334155;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .item-spent {
        text-decoration: line-through;
        opacity: 0.6;
    }

    .spell-slots-line {
        font-size: 0.68rem;
        color: #475569;
        margin: 0.25rem 0;
    }

    .slot-entry {
        margin-right: 0.5rem;
    }

    .spell-group-label {
        font-size: 0.58rem;
        font-weight: 700;
        color: #334155;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        margin: 0.4rem 0 0.1rem;
    }

    .spell-level-tag {
        color: #334155;
        font-size: 0.62rem;
    }

    .conditions-line {
        font-size: 0.75rem;
        color: #f87171;
        margin: 0.5rem 0 0;
    }

    .notes-line {
        font-size: 0.68rem;
        font-style: italic;
        color: #334155;
        margin: 0.35rem 0 0;
    }
</style>
