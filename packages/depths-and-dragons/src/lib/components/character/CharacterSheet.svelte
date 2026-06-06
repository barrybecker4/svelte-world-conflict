<script lang="ts">
    import type { CharacterSheet } from '@dnd/game-core/types';
    import CharacterPortrait from './CharacterPortrait.svelte';
    import SheetStatLine from './SheetStatLine.svelte';
    import CollapsibleSection from '../shared/CollapsibleSection.svelte';
    import { abilityEntries } from '@dnd/game-core/ability/abilityLabels';
    import { formatItemLine } from '@dnd/game-core/sheet/display/formatInventory';
    import { canCastSpell, formatSpellSlotDisplay, showsSpellList } from '@dnd/game-core/spell/spellSlots';
    import SpellNameTooltip from './SpellNameTooltip.svelte';
    import FeatureNameTooltip from './FeatureNameTooltip.svelte';
    import {
        AC_TOOLTIP,
        CURRENCY_TOOLTIP,
        HP_TOOLTIP,
        LEVEL_TOOLTIP,
        xpStatTooltip
    } from '@dnd/game-core/sheet/display/sheetStatTooltips';
    import {
        cantrips,
        characterSubtitle,
        currencyDisplay,
        hpDisplay,
        leveledSpells,
        nonCommonLanguages,
        sheetHpStatus,
        showFeaturesSection,
        type SheetHpStatus
    } from '@dnd/game-core/sheet/display/sheetDisplay';

    function hpStatusClass(status: SheetHpStatus): string {
        switch (status) {
            case 'Wounded':
                return 'text-amber-400/90';
            case 'Critically Wounded':
                return 'text-orange-400/90';
            case 'Unconscious':
                return 'text-orange-400';
            case 'Dead':
                return 'text-red-400/80';
        }
    }

    interface Props {
        sheet: CharacterSheet;
        emphasized?: boolean;
        fixedWidth?: boolean;
    }

    let { sheet, emphasized = false, fixedWidth = false }: Props = $props();

    const abilities = $derived(abilityEntries(sheet.abilities));
    const subtitle = $derived(characterSubtitle(sheet));
    const levelValue = $derived(String(sheet.level));
    const currencyValue = $derived(currencyDisplay(sheet));
    const hpValue = $derived(hpDisplay(sheet));
    const xpValue = $derived(String(sheet.xp ?? 0));
    const xpTooltip = $derived(xpStatTooltip(sheet.xp ?? 0, sheet.level));
    const languages = $derived(nonCommonLanguages(sheet));
    const cantripSpells = $derived(cantrips(sheet));
    const leveled = $derived(leveledSpells(sheet));
    const showSpells = $derived(showsSpellList(sheet));
    const showFeatures = $derived(showFeaturesSection(sheet));
    const hpStatus = $derived(sheetHpStatus(sheet));
</script>

<div
    class="rounded-lg border p-3 text-sm {emphasized
        ? 'border-amber-700/60 bg-amber-950/20'
        : 'border-stone-700 bg-stone-900/60'} {fixedWidth ? 'sheet-fixed-width' : ''}"
>
    <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
            <h3 class="font-semibold text-amber-100">
                {sheet.name}{#if hpStatus}<span class="font-normal text-sm {hpStatusClass(hpStatus)}">
                        · {hpStatus}</span
                    >{/if}
            </h3>
            <p class="mt-0.5 text-xs text-stone-400">{subtitle}</p>
        </div>
        <CharacterPortrait
            race={sheet.race}
            charClass={sheet.class}
            gender={sheet.gender ?? 'Male'}
            characterName={sheet.name}
            size={48}
        />
    </div>

    <div class="mt-2 grid grid-cols-2 gap-3">
        <ul class="space-y-0.5">
            <SheetStatLine label="Level" value={levelValue} tooltip={LEVEL_TOOLTIP} />
            <SheetStatLine label="HP" value={hpValue} tooltip={HP_TOOLTIP} />
            <SheetStatLine label="AC" value={String(sheet.ac)} tooltip={AC_TOOLTIP} />
            <SheetStatLine label="XP" value={xpValue} tooltip={xpTooltip} />
            <SheetStatLine value={currencyValue} tooltip={CURRENCY_TOOLTIP} />
        </ul>
        <div>
            <p class="text-xs font-medium uppercase tracking-wide text-stone-500">Abilities</p>
            <ul class="mt-0.5 space-y-0.5 text-stone-300">
                {#each abilities as { label, score }}
                    <li class="flex justify-between gap-2">
                        <span>{label}</span>
                        <span class="tabular-nums text-stone-400">{score}</span>
                    </li>
                {/each}
            </ul>
        </div>
    </div>

    {#if sheet.inventory.length}
        <CollapsibleSection title="Gear">
            <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                {#each sheet.inventory as item (item.id)}
                    <li>{formatItemLine(item)}</li>
                {/each}
            </ul>
        </CollapsibleSection>
    {/if}

    {#if showSpells}
        <CollapsibleSection title="Spells">
            {#if Object.keys(sheet.spellSlots?.byLevel ?? {}).length}
                <p class="mt-0.5 text-xs text-stone-500">
                    Slots:
                    {#each Object.entries(sheet.spellSlots.byLevel) as [lvl, slot]}
                        <span class="mr-2" title="{slot.used} used of {slot.max}">
                            {formatSpellSlotDisplay(lvl, slot)}
                        </span>
                    {/each}
                </p>
            {/if}
            {#if cantripSpells.length}
                <p class="mt-1 text-xs text-stone-500">Cantrips</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each cantripSpells as spell (spell.id)}
                        <li>
                            <SpellNameTooltip {spell} />
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if leveled.length}
                <p class="mt-1 text-xs text-stone-500">Leveled</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each leveled as spell (spell.id)}
                        <li class={canCastSpell(sheet, spell) ? '' : 'line-through opacity-60'}>
                            <SpellNameTooltip {spell} />
                            <span class="text-stone-600"> (L{spell.level})</span>
                        </li>
                    {/each}
                </ul>
            {/if}
        </CollapsibleSection>
    {/if}

    {#if showFeatures}
        <CollapsibleSection title="Features">
            {#if sheet.features?.length}
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each sheet.features as feat}
                        <li><FeatureNameTooltip name={feat} /></li>
                    {/each}
                </ul>
            {/if}
            {#if languages.length}
                <p class="mt-1 text-xs text-stone-500">Languages</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 pl-2 text-stone-400">
                    {#each languages as lang}
                        <li><FeatureNameTooltip name={lang} /></li>
                    {/each}
                </ul>
            {/if}
        </CollapsibleSection>
    {/if}

    {#if sheet.conditions.length}
        <p class="mt-2 text-red-300">Conditions: {sheet.conditions.join(', ')}</p>
    {/if}
    {#if sheet.notes}
        <p class="mt-2 text-xs italic text-stone-500">{sheet.notes}</p>
    {/if}
</div>

<style>
    .sheet-fixed-width {
        width: 280px;
        max-width: 280px;
        box-sizing: border-box;
    }
</style>
