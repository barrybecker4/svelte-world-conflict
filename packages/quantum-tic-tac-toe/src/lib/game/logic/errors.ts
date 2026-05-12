/** Closing edge completes a graph cycle but no valid collapse branch exists (e.g. blocked by locked marks). */
export class IllegalSpookyMoveError extends Error {
    constructor() {
        super('Illegal spooky move: this link closes a loop that cannot be collapsed with the current locked marks.');
        this.name = 'IllegalSpookyMoveError';
    }
}
