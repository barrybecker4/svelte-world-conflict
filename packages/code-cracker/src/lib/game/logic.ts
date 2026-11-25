/** Public match-engine API. Implementation lives in focused modules. */
export { createEmptyBoard, createInitialCodeCracker } from './boards';
export { setSecretDraft, lockSecret, lockRandomSecret } from './secret';
export { submitGuess, applyScoreForBoard, enforceScoreDeadlines } from './guessFlow';
export { resignSeat } from './resign';
export { guesserSlots } from './playerSlots';
