import type { Analysis, Question, Quiz, Verdict } from "@/core/work";

/** What an agent can think about. It never touches the database or the network. */
export type Brain = {
  source: "gemini" | "demo";
  analyse(averages: { topic: string; percent: number }[]): Promise<Analysis>;
  /** The same seed gives the same quiz, which keeps demos repeatable. */
  writeQuiz(topic: string, seed: string): Promise<Quiz>;
  /** Sees the questions only. The writer's answers are withheld. */
  verifyQuiz(questions: Omit<Question, "answer">[]): Promise<Verdict>;
};

/** The model could not be reached or used. Says nothing about the agent's work. */
export class BrainUnavailable extends Error {}
