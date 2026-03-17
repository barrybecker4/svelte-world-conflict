/**
 * Discrete-time ODE step helpers for macro economic dynamics.
 * Pure functions; no game state dependencies.
 */

/**
 * One Euler step for the logistic ODE: dA/dt = k * A * (1 - A/L).
 * Used for S-curve adoption (e.g. Bitcoin adoption with L = 100).
 *
 * @param A current value
 * @param k growth rate (per unit time)
 * @param L carrying capacity (ceiling)
 * @param dt time step
 * @returns next value, clamped to [0, L]
 */
export function logisticStep(A: number, k: number, L: number, dt: number): number {
    if (L <= 0) return A;
    const next = A + dt * k * A * (1 - A / L);
    return Math.max(0, Math.min(L, next));
}

/**
 * One Euler step for linear adjustment: dx/dt = lambda * (xTarget - x).
 * Used for mean reversion (inflation, sentiment).
 *
 * @param x current value
 * @param xTarget equilibrium/target value
 * @param lambda adjustment speed (per unit time)
 * @param dt time step
 * @returns next value (not clamped; caller may clamp)
 */
export function adjustmentStep(
    x: number,
    xTarget: number,
    lambda: number,
    dt: number
): number {
    return x + dt * lambda * (xTarget - x);
}
