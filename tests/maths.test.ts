import { expect, test } from "vitest";
import { evaluate, formatFraction, parseAnswer, sameValue } from "@/core/maths";

const value = (text: string) => {
  const result = evaluate(text);
  return result && formatFraction(result);
};

test.each([
  ["1/3 + 1/6", "1/2"],
  ["2 + 3 * 4", "14"],
  ["(2 + 3) * 4", "20"],
  ["10 - 3 - 2", "5"],
  ["48 * 5 / (3 + 5)", "30"],
  ["-4 / 6", "-2/3"],
  ["0.1 + 0.2", "3/10"],
])("%s = %s", (text, expected) => {
  expect(value(text)).toBe(expected);
});

test.each(["", "1 +", "(1 + 2", "1 / 0", "2 x 3", "process.exit()", "1 2"])(
  "refuses %j",
  (text) => expect(evaluate(text)).toBeNull(),
);

test("compares answers by value, not by how they are written", () => {
  expect(sameValue(parseAnswer("0.5"), parseAnswer("2/4"))).toBe(true);
  expect(sameValue(parseAnswer("0.33"), parseAnswer("1/3"))).toBe(false);
  // An unfinished sum is not an answer.
  expect(parseAnswer("1/3 + 1/6")).toBeNull();
});
