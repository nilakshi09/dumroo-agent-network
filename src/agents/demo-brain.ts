import { createHash } from "node:crypto";
import { evaluate, formatFraction } from "@/core/maths";
import { QUESTIONS_PER_QUIZ, type Question } from "@/core/work";
import type { Brain } from "./brain";

type Pick = (min: number, max: number) => number;
type Template = (pick: Pick) => Omit<Question, "answer">;

const TEMPLATES: Record<string, Template[]> = {
  Fractions: [
    (pick) => {
      const [a, b, c, d] = [pick(1, 4), pick(5, 9), pick(1, 3), pick(4, 8)];
      return {
        prompt: `Work out ${a}/${b} + ${c}/${d}. Give your answer in its simplest form.`,
        expression: `${a}/${b} + ${c}/${d}`,
      };
    },
    (pick) => {
      const [a, b, c] = [pick(2, 5), pick(6, 9), pick(3, 12)];
      return {
        prompt: `A recipe uses ${a}/${b} of a cup of milk. How many cups are needed for ${c} batches?`,
        expression: `${a}/${b} * ${c}`,
      };
    },
  ],
  Ratios: [
    (pick) => {
      const [a, b, k] = [pick(1, 4), pick(5, 8), pick(3, 12)];
      return {
        prompt: `Share ${(a + b) * k} sweets in the ratio ${a}:${b}. How many are in the larger share?`,
        expression: `${(a + b) * k} * ${b} / (${a} + ${b})`,
      };
    },
  ],
  Percentages: [
    (pick) => {
      const [p, n] = [pick(1, 19) * 5, pick(2, 20) * 20];
      return { prompt: `Find ${p}% of ${n}.`, expression: `${p} * ${n} / 100` };
    },
  ],
  "Linear equations": [
    (pick) => {
      const [a, x, b] = [pick(2, 9), pick(2, 12), pick(1, 20)];
      const total = a * x + b;
      return {
        prompt: `Solve ${a}x + ${b} = ${total}.`,
        expression: `(${total} - ${b}) / ${a}`,
      };
    },
  ],
  "Area and perimeter": [
    (pick) => {
      const [l, w] = [pick(6, 15), pick(2, 5)];
      return {
        prompt: `A rectangle is ${l} cm long and ${w} cm wide. Find its perimeter in cm.`,
        expression: `2 * (${l} + ${w})`,
      };
    },
    (pick) => {
      const [l, w] = [pick(6, 15), pick(2, 5)];
      return {
        prompt: `A rectangle is ${l} cm long and ${w} cm wide. Find its area in square cm.`,
        expression: `${l} * ${w}`,
      };
    },
  ],
};

function seededPick(seed: string): Pick {
  let turn = 0;
  return (min, max) => {
    const hash = createHash("sha256").update(`${seed}:${turn++}`).digest();
    return min + (hash.readUInt32BE() % (max - min + 1));
  };
}

const solve = (expression: string) => {
  const value = evaluate(expression);
  return value ? formatFraction(value) : "";
};

/** Follows fixed rules instead of calling an AI model, so it needs no key. */
export const demoBrain: Brain = {
  source: "demo",

  async analyse(averages) {
    const weakest = averages.reduce((a, b) => (b.percent < a.percent ? b : a));
    return { topic: weakest.topic };
  },

  async writeQuiz(topic, seed) {
    const templates = TEMPLATES[topic];
    if (!templates) throw new Error(`No question templates for ${topic}`);
    const pick = seededPick(seed);
    const questions = new Map<string, Question>();
    for (let i = 0; questions.size < QUESTIONS_PER_QUIZ; i++) {
      const question = templates[i % templates.length](pick);
      questions.set(question.expression, {
        ...question,
        answer: solve(question.expression),
      });
    }
    return { topic, questions: [...questions.values()] };
  },

  async verifyQuiz(questions) {
    return { answers: questions.map((q) => solve(q.expression)), mismatched: [] };
  },
};
