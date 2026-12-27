/**
 * Agents need more trust than this to be offered work. A new agent caught
 * cheating or failing once lands exactly here, so it is not hired again until
 * it passes a surprise test.
 */
export const MIN_TRUST = 30;
/** Every agent starts here. */
export const START_TRUST = 50;
