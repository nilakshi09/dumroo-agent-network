/** An exact fraction, always in lowest terms with a positive denominator. */
export type Fraction = { n: bigint; d: bigint };

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

function fraction(n: bigint, d: bigint): Fraction {
  if (d === 0n) throw new Error("Division by zero");
  const sign = d < 0n ? -1n : 1n;
  const g = gcd(n < 0n ? -n : n, d < 0n ? -d : d);
  return { n: (sign * n) / g, d: (sign * d) / g };
}

/**
 * Works out + - * / and brackets exactly, or returns null if the text is not
 * a sum. Uses fractions rather than decimals, so 1/3 stays 1/3. Never eval:
 * these strings come from agents.
 */
export function evaluate(text: string): Fraction | null {
  if (text.length > 100) return null;
  const tokens = text.match(/\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  if (tokens.join("") !== text.replace(/\s/g, "")) return null;
  let at = 0;

  function atom(): Fraction {
    const token = tokens[at++];
    if (token === "-") {
      const value = atom();
      return { n: -value.n, d: value.d };
    }
    if (token === "(") {
      const value = sum();
      if (tokens[at++] !== ")") throw new Error("Missing bracket");
      return value;
    }
    if (!token || !/^\d/.test(token)) throw new Error("Expected a number");
    const [whole, decimals = ""] = token.split(".");
    return fraction(BigInt(whole + decimals), 10n ** BigInt(decimals.length));
  }

  function product(): Fraction {
    let left = atom();
    while (tokens[at] === "*" || tokens[at] === "/") {
      const operator = tokens[at++];
      const right = atom();
      left =
        operator === "*"
          ? fraction(left.n * right.n, left.d * right.d)
          : fraction(left.n * right.d, left.d * right.n);
    }
    return left;
  }

  function sum(): Fraction {
    let left = product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      const sign = tokens[at++] === "+" ? 1n : -1n;
      const right = product();
      left = fraction(left.n * right.d + sign * right.n * left.d, left.d * right.d);
    }
    return left;
  }

  try {
    const value = sum();
    return at === tokens.length ? value : null;
  } catch {
    return null;
  }
}

/** Reads a final answer: a whole number, a decimal or a single fraction. */
export function parseAnswer(text: string): Fraction | null {
  const trimmed = text.trim();
  return /^-?\d+(\.\d+)?(\/\d+)?$/.test(trimmed) ? evaluate(trimmed) : null;
}

export const sameValue = (a: Fraction | null, b: Fraction | null) =>
  a !== null && b !== null && a.n === b.n && a.d === b.d;

export const formatFraction = ({ n, d }: Fraction) =>
  d === 1n ? `${n}` : `${n}/${d}`;
