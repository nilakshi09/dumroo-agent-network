import { demoBrain } from "./demo-brain";
import { createGeminiBrain } from "./gemini-brain";

export const usesAi = () => Boolean(process.env.GEMINI_API_KEY);

/** Real AI when a key is set, fixed demo rules otherwise. */
export function chooseBrain() {
  const key = process.env.GEMINI_API_KEY;
  return key ? createGeminiBrain(key, process.env.GEMINI_MODEL) : demoBrain;
}
