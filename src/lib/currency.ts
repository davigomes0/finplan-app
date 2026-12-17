/**
 * Safe integer bounds compatible with PostgreSQL INT4 (2,147,483,647 max).
 * Limits individual monetary amounts to R$ 20,000,000.00.
 */
export const MAX_SAFE_CENTS = 2_000_000_000;
export const MIN_SAFE_CENTS = -2_000_000_000;

export interface FormatBRLOptions {
  readonly includeSymbol?: boolean;
  readonly showPositiveSign?: boolean;
}

const integerFormatterPtBR = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
});

/**
 * Ensures a monetary value is a safe integer within PostgreSQL INT4-compatible bounds.
 */
export function assertSafeCents(cents: number): number {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(
      `Monetary value must be a safe integer in cents. Received: ${String(cents)}`,
    );
  }
  if (cents > MAX_SAFE_CENTS || cents < MIN_SAFE_CENTS) {
    throw new RangeError(
      `Monetary value out of allowed range [${MIN_SAFE_CENTS}, ${MAX_SAFE_CENTS}]. Received: ${cents}`,
    );
  }
  return cents;
}

/**
 * Formats an integer amount in cents to pt-BR BRL currency string without floating-point math.
 * Examples:
 * - 123456 -> "R$ 1.234,56"
 * - -5000  -> "-R$ 50,00"
 * - 0      -> "R$ 0,00"
 */
export function formatCentsToBRL(
  cents: number,
  options: FormatBRLOptions = {},
): string {
  assertSafeCents(cents);

  const { includeSymbol = true, showPositiveSign = false } = options;
  const isNegative = cents < 0;
  const absoluteCents = Math.abs(cents);
  const integerPart = Math.trunc(absoluteCents / 100);
  const fractionalPart = absoluteCents % 100;

  const formattedInteger = integerFormatterPtBR.format(integerPart);
  const formattedFraction = String(fractionalPart).padStart(2, "0");
  const numericPart = `${formattedInteger},${formattedFraction}`;
  const prefix = includeSymbol ? "R$ " : "";

  if (isNegative) {
    return `-${prefix}${numericPart}`;
  }
  if (showPositiveSign && cents > 0) {
    return `+${prefix}${numericPart}`;
  }
  return `${prefix}${numericPart}`;
}

/**
 * Deterministically parses a BRL (or plain decimal) currency string into integer cents.
 * Never uses parseFloat or floating-point multiplication.
 *
 * Supported formats:
 * - "R$ 1.234,56", "1.234,56", "1234,56", "1234,5", "1234"
 * - "-R$ 50,25", "R$ -50,25", "-50,25"
 * - "19.99" (dot decimal when no comma is present and 1-2 digits follow the single dot)
 */
export function parseBRLToCents(rawInput: string): number {
  const trimmed = rawInput.trim();
  if (trimmed.length === 0) {
    throw new Error("Valor monetário não pode ser vazio.");
  }

  // Strip optional BRL currency symbol and whitespace
  const withoutSymbol = trimmed
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "");

  if (withoutSymbol.length === 0) {
    throw new Error("Valor monetário inválido.");
  }

  let isNegative = false;
  let unsigned = withoutSymbol;

  if (unsigned.startsWith("-")) {
    isNegative = true;
    unsigned = unsigned.slice(1);
  } else if (unsigned.startsWith("+")) {
    unsigned = unsigned.slice(1);
  }

  if (unsigned.length === 0 || !/^[\d.,]+$/.test(unsigned)) {
    throw new Error(`Valor monetário inválido: "${rawInput}"`);
  }

  const { integerDigits, fractionalDigits } = splitNumericParts(unsigned, rawInput);

  if (integerDigits.length === 0 || fractionalDigits.length > 2) {
    throw new Error(`Valor monetário inválido: "${rawInput}"`);
  }

  const normalizedFraction = fractionalDigits.padEnd(2, "0");
  const integerValue = Number(integerDigits);
  const fractionalValue = Number(normalizedFraction);

  if (!Number.isSafeInteger(integerValue) || !Number.isSafeInteger(fractionalValue)) {
    throw new Error(`Valor monetário fora do limite seguro: "${rawInput}"`);
  }

  const absoluteCents = integerValue * 100 + fractionalValue;
  const signedCents = isNegative && absoluteCents > 0 ? -absoluteCents : absoluteCents;

  return assertSafeCents(signedCents);
}

/**
 * Non-throwing variant of parseBRLToCents for controlled form inputs.
 */
export function tryParseBRLToCents(rawInput: string): number | null {
  try {
    return parseBRLToCents(rawInput);
  } catch {
    return null;
  }
}

/**
 * Sums an array of integer cent values safely.
 */
export function sumCents(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    assertSafeCents(value);
    total += value;
  }
  return assertSafeCents(total);
}

interface NumericParts {
  readonly integerDigits: string;
  readonly fractionalDigits: string;
}

function splitNumericParts(unsigned: string, originalInput: string): NumericParts {
  const commaCount = countOccurrences(unsigned, ",");
  const dotCount = countOccurrences(unsigned, ".");

  if (commaCount > 1) {
    throw new Error(`Formato monetário inválido: "${originalInput}"`);
  }

  // pt-BR format with decimal comma (e.g., "1.234,56" or "1234,5")
  if (commaCount === 1) {
    const [rawInteger = "", rawFraction = ""] = unsigned.split(",");
    if (rawFraction.includes(".")) {
      throw new Error(`Formato monetário inválido: "${originalInput}"`);
    }
    if (dotCount > 0 && !isValidThousandsGrouping(rawInteger)) {
      throw new Error(`Separador de milhar inválido: "${originalInput}"`);
    }
    return {
      integerDigits: rawInteger.replace(/\./g, ""),
      fractionalDigits: rawFraction,
    };
  }

  // No comma: check whether dot(s) are thousands separators or a US decimal dot
  if (dotCount === 0) {
    return { integerDigits: unsigned, fractionalDigits: "" };
  }

  if (dotCount === 1) {
    const [left = "", right = ""] = unsigned.split(".");
    // 1 or 2 digits after single dot -> treat as decimal fraction (e.g., "19.99", "10.5")
    if (right.length >= 1 && right.length <= 2) {
      return { integerDigits: left, fractionalDigits: right };
    }
    // 3 digits after single dot with valid leading group -> pt-BR thousands separator (e.g., "1.000")
    if (right.length === 3 && isValidThousandsGrouping(unsigned)) {
      return { integerDigits: `${left}${right}`, fractionalDigits: "" };
    }
    throw new Error(`Formato monetário inválido: "${originalInput}"`);
  }

  // Multiple dots without comma -> must be strict thousands grouping (e.g., "1.234.567")
  if (!isValidThousandsGrouping(unsigned)) {
    throw new Error(`Separador de milhar inválido: "${originalInput}"`);
  }

  return {
    integerDigits: unsigned.replace(/\./g, ""),
    fractionalDigits: "",
  };
}

function isValidThousandsGrouping(value: string): boolean {
  return /^\d{1,3}(\.\d{3})+$/.test(value);
}

function countOccurrences(text: string, char: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === char) {
      count += 1;
    }
  }
  return count;
}
