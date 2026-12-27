import { z } from "zod";
import { evaluate, formatFraction, parseAnswer, sameValue } from "./maths";

export const QUESTIONS_PER_QUIZ = 5;

export const analysisSchema = z.object({ topic: z.string().min(1).max(60) });

const questionSchema = z.object({
  prompt: z.string().min(1).max(300),
  /** The sum that solves the question, so anyone can check the answer. */
  expression: z
    .string()
    .regex(/\d\s*\)*\s*[-+*/]/, "must contain a calculation")
    .refine((text) => evaluate(text) !== null, "must be a valid calculation"),
  answer: z.string().min(1).max(20),
});

export const quizSchema = z
  .object({
    topic: z.string(),
    questions: z.array(questionSchema).length(QUESTIONS_PER_QUIZ),
  })
  .refine(
    ({ questions }) =>
      new Set(questions.map((q) => q.expression.replace(/\s/g, ""))).size ===
      questions.length,
    "must not repeat a question",
  );

export const verdictSchema = z.object({
  answers: z.array(z.string().max(20)).length(QUESTIONS_PER_QUIZ),
  /** Numbers of questions whose wording does not match their calculation. */
  mismatched: z
    .array(z.number().int().min(1).max(QUESTIONS_PER_QUIZ))
    .default([]),
});

export type Analysis = z.infer<typeof analysisSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type Question = Quiz["questions"][number];
export type Verdict = z.infer<typeof verdictSchema>;

export type Check = { passed: boolean; reason: string };

/** Compares answers with the network's own working, question by question. */
export function checkAnswers(questions: Question[], answers: string[]): Check {
  const wrong = questions.flatMap((question, i) => {
    const correct = evaluate(question.expression);
    if (sameValue(correct, parseAnswer(answers[i] ?? ""))) return [];
    const expected = correct ? formatFraction(correct) : "unknown";
    return [`question ${i + 1} should be ${expected}, not ${answers[i]}`];
  });
  return wrong.length === 0
    ? { passed: true, reason: `All ${questions.length} answers are correct.` }
    : {
        passed: false,
        reason: `${wrong.length} of ${questions.length} answers are wrong: ${wrong.join("; ")}.`,
      };
}
