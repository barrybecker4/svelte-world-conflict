import { effectiveMigrationCostBytes } from './fit';
import type { Archetype, CoopPing, CoopRole, PingKind, PlayerSeat } from './types';
import type { SchemeId } from '../types';

/** Security Researcher heal per research action. */
export const RESEARCH_HEAL = 10;

/** Node Operator once-per-epoch block-byte relay boost. */
export const NODE_RELAY_BOOST_BYTES = 2_000;

/** Hardware Lead discount on cold-vault / hardware-wallet migrations. */
export const HARDWARE_COST_FACTOR = 0.8;

export const MAX_PINGS = 12;

export const ROLE_ABILITY_SUMMARY: Record<CoopRole, string> = {
    'hardware-lead': '20% cheaper cold & hardware migrations',
    'node-operator': `Once/epoch: +${NODE_RELAY_BOOST_BYTES.toLocaleString()} B relay boost`,
    'security-researcher': 'Only role that can Research (+10 HP)',
    'wallet-owner': 'Once/epoch: shield a wallet from Shor loss'
};

export function seatByIndex(seats: PlayerSeat[], seatIndex: number): PlayerSeat | undefined {
    return seats.find(seat => seat.slotIndex === seatIndex);
}

export function canResearch(role: CoopRole): boolean {
    return role === 'security-researcher';
}

export function canRelayBoost(role: CoopRole): boolean {
    return role === 'node-operator';
}

export function canShield(role: CoopRole): boolean {
    return role === 'wallet-owner';
}

export function hardwareDiscountApplies(role: CoopRole, archetype: Archetype): boolean {
    return role === 'hardware-lead' && (archetype === 'cold-vault' || archetype === 'hardware-wallet');
}

export function migrationCostForRole(
    schemeId: SchemeId,
    schemeHealth: number,
    healthCostThreshold: number | null,
    role: CoopRole,
    archetype: Archetype
): number {
    const base = effectiveMigrationCostBytes(schemeId, schemeHealth, healthCostThreshold);
    if (!hardwareDiscountApplies(role, archetype)) return base;
    return Math.round(base * HARDWARE_COST_FACTOR);
}

export function pingDetail(kind: PingKind, seatName: string, walletLabel?: string, schemeLabel?: string): string {
    if (kind === 'focus-wallet') {
        return walletLabel ? `${seatName} pings focus: ${walletLabel}.` : `${seatName} pings: focus a wallet.`;
    }
    if (kind === 'propose-scheme') {
        return walletLabel && schemeLabel
            ? `${seatName} proposes ${schemeLabel} for ${walletLabel}.`
            : `${seatName} proposes a scheme.`;
    }
    if (kind === 'need-research') {
        return schemeLabel ? `${seatName} asks for research on ${schemeLabel}.` : `${seatName} asks for research.`;
    }
    return `${seatName} asks for a byte boost.`;
}

export function appendPing(pings: CoopPing[], ping: CoopPing): CoopPing[] {
    const next = [...pings, ping];
    if (next.length <= MAX_PINGS) return next;
    return next.slice(next.length - MAX_PINGS);
}
